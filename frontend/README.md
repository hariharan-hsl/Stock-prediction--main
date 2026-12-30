# StockPulse Frontend

React 19 + Vite 8 single-page application for the StockPulse dashboard: search, stock charts with technical indicators, predictions, sentiment, comparison, and the landing page. It is the presentation tier of the StockPulse system; the Flask backend lives in the repository root's `backend/` folder.

## Scripts

```bash
npm run dev      # start the Vite dev server (http://localhost:5173)
npm run build    # production build (outputs to dist/)
npm run lint     # ESLint (flat config)
npm run preview  # serve the production build locally
```

## Environment

Create `frontend/.env.local` (not committed) to override the API base URL:

```bash
VITE_API_URL=/api
```

The default is `http://127.0.0.1:5000/api`. With `/api`, the Vite dev server proxy forwards `/api` requests to the Flask backend (see `vite.config.js`).

## Structure

See the root `README.md` for the complete project structure and the `docs/` folder for detailed documentation:

- `docs/FOLDER_STRUCTURE.md`
- `docs/ARCHITECTURE.md`
- `docs/PROJECT_WORKFLOW.md`
- `docs/SETUP_GUIDE.md`

This file replaces the default Vite template README.
