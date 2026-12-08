/**
 * Vanilla JavaScript Menu Search & Filtering Engine
 *
 * Implements:
 * - Phase 1: Asynchronous fetching via fetch() with async/await and try/catch error handling
 * - Phase 2: Event-driven real-time filtering on item names, categories, and category flags
 * - Phase 3: Secure, high-performance DOM rendering using DocumentFragment, createElement, and textContent
 */

const DEFAULT_API_ENDPOINT = "./data/menu.json";

/**
 * Formats a numeric price using Intl.NumberFormat.
 * @param {number} amount
 * @param {string} currency
 * @returns {string}
 */
function formatPrice(amount, currency = "INR") {
  const locale = currency === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    return `₹${Number(amount).toFixed(2)}`;
  }
}

/**
 * Phase 1: Asynchronous Fetching
 * Fetches merchant menu JSON from the specified endpoint with robust try/catch handling.
 *
 * @param {string} endpointUrl
 * @param {AbortSignal} [signal]
 * @returns {Promise<{ merchant: { name: string, currency: string }, items: Array<object> }>}
 */
export async function fetchMenuData(endpointUrl = DEFAULT_API_ENDPOINT, signal) {
  try {
    const response = await fetch(endpointUrl, {
      method: "GET",
      headers: {
        Accept: "application/json",
      },
      signal,
    });

    if (!response.ok) {
      throw new Error(
        `Failed to load menu data (HTTP ${response.status}: ${response.statusText})`
      );
    }

    const payload = await response.json();

    if (!payload || !Array.isArray(payload.items)) {
      throw new Error("Invalid menu payload: expected an 'items' array.");
    }

    const merchant = {
      name:
        typeof payload.merchant?.name === "string"
          ? payload.merchant.name
          : "Merchant Menu",
      currency:
        typeof payload.merchant?.currency === "string"
          ? payload.merchant.currency
          : "INR",
    };

    return { merchant, items: payload.items };
  } catch (error) {
    if (error.name === "AbortError") {
      throw error;
    }
    console.error("[MenuEngine] Error fetching menu:", error);
    throw new Error(
      error.message || "Unable to retrieve menu data from the API."
    );
  }
}

/**
 * Builds a pre-normalized search index from raw menu items to keep
 * real-time keystroke filtering fast without repeated allocations.
 *
 * @param {Array<object>} rawItems
 * @returns {Array<object>}
 */
export function buildSearchIndex(rawItems) {
  return rawItems.map((item) => {
    const name = String(item.name ?? "");
    const category = String(item.category ?? "Uncategorized");
    const flags = Array.isArray(item.flags)
      ? item.flags.map((flag) => String(flag))
      : [];

    return {
      raw: item,
      normalizedName: name.toLowerCase(),
      normalizedCategory: category.toLowerCase(),
      normalizedFlags: flags.map((flag) => flag.toLowerCase()),
    };
  });
}

/**
 * Phase 2: Event-Driven Processing (Filtration Algorithm)
 * Filters indexed menu items in real time by search query (matching item name,
 * category, or category flags), plus optional active category and flag filters.
 *
 * @param {Array<object>} indexedItems
 * @param {{ query?: string, category?: string, flag?: string }} criteria
 * @returns {Array<object>}
 */
export function filterMenuItems(
  indexedItems,
  { query = "", category = "all", flag = "all" } = {}
) {
  const normalizedQuery = query.trim().toLowerCase();
  const normalizedCategory = category.trim().toLowerCase();
  const normalizedFlag = flag.trim().toLowerCase();

  const results = [];

  for (let i = 0; i < indexedItems.length; i += 1) {
    const entry = indexedItems[i];

    if (
      normalizedCategory !== "all" &&
      entry.normalizedCategory !== normalizedCategory
    ) {
      continue;
    }

    if (
      normalizedFlag !== "all" &&
      !entry.normalizedFlags.includes(normalizedFlag)
    ) {
      continue;
    }

    if (normalizedQuery.length > 0) {
      const matchesName = entry.normalizedName.includes(normalizedQuery);
      const matchesCategory = entry.normalizedCategory.includes(normalizedQuery);
      const matchesFlag = entry.normalizedFlags.some((itemFlag) =>
        itemFlag.includes(normalizedQuery)
      );

      if (!matchesName && !matchesCategory && !matchesFlag) {
        continue;
      }
    }

    results.push(entry.raw);
  }

  return results;
}

/**
 * Phase 3: Dynamic DOM Re-rendering (XSS-Safe)
 * Creates a single menu item card using createElement and textContent only.
 *
 * @param {object} item
 * @param {string} currency
 * @returns {HTMLElement}
 */
function createMenuItemCard(item, currency) {
  const card = document.createElement("article");
  card.className = "menu-card";
  if (item.available === false) {
    card.classList.add("menu-card--unavailable");
  }

  const header = document.createElement("div");
  header.className = "menu-card__header";

  const title = document.createElement("h2");
  title.className = "menu-card__title";
  title.textContent = String(item.name ?? "Unnamed Item");

  const price = document.createElement("span");
  price.className = "menu-card__price";
  price.textContent = formatPrice(Number(item.price ?? 0), currency);

  header.append(title, price);

  const metaRow = document.createElement("div");
  metaRow.className = "menu-card__meta";

  const categoryBadge = document.createElement("span");
  categoryBadge.className = "badge badge--category";
  categoryBadge.textContent = String(item.category ?? "Uncategorized");
  metaRow.appendChild(categoryBadge);

  if (item.available === false) {
    const unavailableBadge = document.createElement("span");
    unavailableBadge.className = "badge badge--unavailable";
    unavailableBadge.textContent = "Sold Out";
    metaRow.appendChild(unavailableBadge);
  }

  const description = document.createElement("p");
  description.className = "menu-card__description";
  description.textContent = String(item.description ?? "");

  card.append(header, metaRow, description);

  if (Array.isArray(item.flags) && item.flags.length > 0) {
    const flagList = document.createElement("ul");
    flagList.className = "menu-card__flags";
    flagList.setAttribute("aria-label", "Category flags");

    for (const flag of item.flags) {
      const flagItem = document.createElement("li");
      flagItem.className = "flag-chip";
      flagItem.textContent = String(flag);
      flagList.appendChild(flagItem);
    }

    card.appendChild(flagList);
  }

  return card;
}

/**
 * Clears and rebuilds the catalog DOM container safely without innerHTML.
 *
 * @param {HTMLElement} container
 * @param {Array<object>} items
 * @param {string} currency
 */
export function renderMenuCatalog(container, items, currency = "INR") {
  container.replaceChildren();

  if (items.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "status-panel status-panel--empty";
    emptyState.setAttribute("role", "status");

    const heading = document.createElement("p");
    heading.className = "status-panel__title";
    heading.textContent = "No matching menu items found";

    const hint = document.createElement("p");
    hint.className = "status-panel__subtitle";
    hint.textContent =
      "Try a different item name, category, or clear your active filters.";

    emptyState.append(heading, hint);
    container.appendChild(emptyState);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of items) {
    fragment.appendChild(createMenuItemCard(item, currency));
  }

  container.appendChild(fragment);
}

/**
 * Populates a <select> element securely using createElement and textContent.
 *
 * @param {HTMLSelectElement} selectEl
 * @param {Array<string>} values
 * @param {string} allLabel
 */
function populateFilterSelect(selectEl, values, allLabel) {
  if (!selectEl) return;

  selectEl.replaceChildren();
  const defaultOption = document.createElement("option");
  defaultOption.value = "all";
  defaultOption.textContent = allLabel;
  selectEl.appendChild(defaultOption);

  for (const value of values) {
    const option = document.createElement("option");
    option.value = value.toLowerCase();
    option.textContent = value;
    selectEl.appendChild(option);
  }
}

/**
 * Renders a loading or error status panel securely into the catalog container.
 *
 * @param {HTMLElement} container
 * @param {"loading"|"error"} type
 * @param {string} message
 * @param {Function} [onRetry]
 */
function renderStatusMessage(container, type, message, onRetry) {
  container.replaceChildren();

  const panel = document.createElement("div");
  panel.className = `status-panel status-panel--${type}`;
  panel.setAttribute("role", type === "error" ? "alert" : "status");

  const text = document.createElement("p");
  text.className = "status-panel__title";
  text.textContent = message;
  panel.appendChild(text);

  if (type === "error" && typeof onRetry === "function") {
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "btn-retry";
    retryBtn.textContent = "Retry Loading Menu";
    retryBtn.addEventListener("click", onRetry);
    panel.appendChild(retryBtn);
  }

  container.appendChild(panel);
}

/**
 * Initializes the menu search and filtering engine on the page.
 *
 * @param {object} [options]
 * @param {string} [options.endpointUrl]
 */
export async function initMenuEngine(options = {}) {
  const endpointUrl = options.endpointUrl || DEFAULT_API_ENDPOINT;

  const merchantTitleEl = document.getElementById("merchant-name");
  const searchInputEl = document.getElementById("menu-search");
  const categorySelectEl = document.getElementById("category-filter");
  const flagSelectEl = document.getElementById("flag-filter");
  const resetBtnEl = document.getElementById("reset-filters");
  const resultsCountEl = document.getElementById("results-count");
  const catalogEl = document.getElementById("menu-catalog");

  if (!catalogEl || !searchInputEl) {
    throw new Error(
      "Required DOM elements (#menu-catalog, #menu-search) were not found."
    );
  }

  const state = {
    currency: "INR",
    indexedItems: [],
    query: "",
    category: "all",
    flag: "all",
    abortController: null,
  };

  function updateView() {
    const filtered = filterMenuItems(state.indexedItems, {
      query: state.query,
      category: state.category,
      flag: state.flag,
    });

    if (resultsCountEl) {
      const total = state.indexedItems.length;
      resultsCountEl.textContent = `Showing ${filtered.length} of ${total} items`;
    }

    renderMenuCatalog(catalogEl, filtered, state.currency);
  }

  async function loadMenu() {
    if (state.abortController) {
      state.abortController.abort();
    }
    state.abortController = new AbortController();

    renderStatusMessage(catalogEl, "loading", "Loading live merchant menu...");
    if (resultsCountEl) {
      resultsCountEl.textContent = "Fetching menu...";
    }

    try {
      const { merchant, items } = await fetchMenuData(
        endpointUrl,
        state.abortController.signal
      );

      state.currency = merchant.currency;
      state.indexedItems = buildSearchIndex(items);

      if (merchantTitleEl) {
        merchantTitleEl.textContent = merchant.name;
      }

      const uniqueCategories = Array.from(
        new Set(items.map((item) => String(item.category ?? "Uncategorized")))
      ).sort();

      const uniqueFlags = Array.from(
        new Set(
          items.flatMap((item) =>
            Array.isArray(item.flags) ? item.flags.map(String) : []
          )
        )
      ).sort();

      populateFilterSelect(categorySelectEl, uniqueCategories, "All Categories");
      populateFilterSelect(flagSelectEl, uniqueFlags, "All Flags");

      updateView();
    } catch (error) {
      if (error.name === "AbortError") {
        return;
      }
      if (resultsCountEl) {
        resultsCountEl.textContent = "Menu unavailable";
      }
      renderStatusMessage(catalogEl, "error", error.message, loadMenu);
    }
  }

  // Phase 2: Bind event-driven listeners for real-time filtering
  searchInputEl.addEventListener("input", (event) => {
    state.query = event.target.value;
    updateView();
  });

  if (categorySelectEl) {
    categorySelectEl.addEventListener("change", (event) => {
      state.category = event.target.value;
      updateView();
    });
  }

  if (flagSelectEl) {
    flagSelectEl.addEventListener("change", (event) => {
      state.flag = event.target.value;
      updateView();
    });
  }

  if (resetBtnEl) {
    resetBtnEl.addEventListener("click", () => {
      state.query = "";
      state.category = "all";
      state.flag = "all";
      searchInputEl.value = "";
      if (categorySelectEl) categorySelectEl.value = "all";
      if (flagSelectEl) flagSelectEl.value = "all";
      updateView();
    });
  }

  await loadMenu();
}

// Auto-initialize when loaded as a browser ES module in a document containing #menu-catalog
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("menu-catalog")) {
      initMenuEngine();
    }
  });
}
