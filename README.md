# Live Menu Search & Filtering Engine (Vanilla JavaScript)

A high-performance, XSS-safe menu search and filtering engine built with **Vanilla JavaScript (ES Modules)**, **HTML5**, and **CSS3**.

## Deliverables & Architecture

- [`menuEngine.js`](./menuEngine.js): Core ES module implementing all three phases:
  1. **Phase 1 — Asynchronous Fetching**: `fetchMenuData()` uses `async/await` with `fetch()`, `AbortController` support, HTTP status validation, JSON schema validation, and `try/catch` error handling.
  2. **Phase 2 — Event-Driven Processing**: `buildSearchIndex()` pre-normalizes item names, categories, and category flags once on load. `input` and `change` listeners trigger `filterMenuItems()` in real time without page reloads.
  3. **Phase 3 — Dynamic DOM Re-rendering**: `renderMenuCatalog()` clears the container with `replaceChildren()` and rebuilds cards using `document.createElement()`, `textContent`, and `DocumentFragment`—with zero `innerHTML` usage to prevent XSS.
- [`data/menu.json`](./data/menu.json): Synthetic mock API JSON endpoint containing merchant metadata and menu items with categories and dietary/tag flags.
- [`index.html`](./index.html) & [`styles.css`](./styles.css): Clean, responsive UI wired to `menuEngine.js`.

## Running Locally

Because ES modules and `fetch()` require an HTTP origin (rather than `file://`), serve the `menu-search-engine` folder with any static server:

```bash
cd menu-search-engine
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.
