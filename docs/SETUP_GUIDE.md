# StockPulse Setup Guide

This guide covers everything needed to install and run StockPulse locally: prerequisites, backend installation, frontend installation, environment variables, running the two servers, production builds, deployment (Render + Vercel), and a troubleshooting table.

For the complete folder-by-folder explanation, see [FOLDER_STRUCTURE.md](FOLDER_STRUCTURE.md). For the full startup/user/data-flow walkthrough, see [PROJECT_WORKFLOW.md](PROJECT_WORKFLOW.md).

---

## Table of Contents

1. [Prerequisites](#1-prerequisites)
2. [Project Layout](#2-project-layout)
3. [Backend Installation](#3-backend-installation)
4. [Frontend Installation](#4-frontend-installation)
5. [Environment Variables](#5-environment-variables)
6. [Running Locally](#6-running-locally)
7. [Production Builds](#7-production-builds)
8. [Deployment](#8-deployment)
9. [Troubleshooting](#9-troubleshooting)

---

## 1. Prerequisites

| Requirement | Version / notes | Check with |
|---|---|---|
| Python | 3.12 (64-bit recommended) | `python --version` / `py --version` |
| Node.js | 20.19+ or 22.12+ (required by Vite 8) | `node --version` |
| npm | 10+ (ships with Node.js) | `npm --version` |
| Git | any recent version | `git --version` |
| Internet access | Needed for Yahoo Finance data and the first `npm install` | — |
| Browser | Chrome / Edge / Firefox (for the UI) | — |

Notes:

- The backend pins packages that support Python 3.9–3.12 (`flask==3.1.0`, `pandas==2.2.3`, `numpy==1.26.4`, `scikit-learn==1.6.1`, `tensorflow==2.18.0`). Python 3.12 is the version used in `render.yaml` (`PYTHON_VERSION=3.12.10`).
- TensorFlow is a 64-bit Python requirement. On 32-bit Python it fails to install.
- On Windows, the plain `python` command may resolve to the Microsoft Store stub. Use `py -3.12` instead (see below).

## 2. Project Layout

```text
Stock-prediction--main/
├── backend/          # Flask API (app.py, requirements.txt, .env.example)
├── frontend/         # React + Vite SPA (index.html, src/, package.json)
├── docs/            # PROJECT_WORKFLOW.md, FOLDER_STRUCTURE.md, ARCHITECTURE.md, SETUP_GUIDE.md
└── screenshots/      # Real screenshots captured from the running app
```

See [FOLDER_STRUCTURE.md](FOLDER_STRUCTURE.md) for the complete explanation of every folder and file.

## 3. Backend Installation

Open a terminal in the repository root, then:

```bash
cd backend
py -3.12 -m venv .venv-local      # Windows (macOS/Linux: python3 -m venv .venv)
backend\.venv-local\Scripts\activate   # Windows; source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
```

Notes:

- `.venv-local/` is the local virtual environment used in this project; it is ignored by Git.
- The first `pip install` downloads TensorFlow and other heavy packages; it can take a few minutes.
- The old `backend/.venv` folder (if present) is broken; do not use it. Use `.venv-local` as described above.
- Flask does not auto-load `.env` files (there is no `python-dotenv` in the backend requirements). Environment variables are read from the shell or from the hosting platform (see [Environment Variables](#5-environment-variables)).

## 4. Frontend Installation

```bash
cd frontend
npm install
```

`npm install` installs React, Vite, Recharts, axios, react-icons, ESLint and the Vite React plugin.

## 5. Environment Variables

Two variables are used:

| Variable | Used by | Default | Purpose |
|---|---|---|---|
| `PORT` | Backend | `5000` | Port for `python app.py` (`app.run(..., port=...)`). Render sets this automatically. |
| `ALLOWED_ORIGINS` | Backend | *(unset: all origins allowed)* | Comma-separated list of allowed browser origins for CORS, e.g. `https://your-app.vercel.app`. Required in production. |
| `VITE_API_URL` | Frontend | `http://127.0.0.1:5000/api` | Base URL of the backend API. Set to `/api` to use the Vite dev proxy (relative URLs). Set to the deployed backend URL in production. |

Template files:

- `backend/.env.example` — documents `PORT` and `ALLOWED_ORIGINS`.
- `frontend/.env.example` — documents `VITE_API_URL`.

To use the Vite proxy instead of a fixed backend URL, create `frontend/.env.local` (not committed) with:

```bash
VITE_API_URL=/api
```

Then requests go to the same origin (`http://localhost:5173/api`) and Vite proxies `/api` to `http://127.0.0.1:5000` (see `frontend/vite.config.js`).

## 6. Running Locally

Start the backend in one terminal (from the `backend/` directory):

```bash
cd backend
py -3.12 -m venv .venv-local
backend\.venv-local\Scripts\activate
pip install -r requirements.txt
python app.py
```

The API listens on `http://127.0.0.1:5000/api`.

Start the frontend in a second terminal (from the `frontend/` directory):

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in a browser.

Quick verification:

- Backend health: open `http://127.0.0.1:5000/api/health` — the response contains `{"status": "ok", ...}`.
- Frontend: the landing page loads, and clicking a ticker (e.g., `#AAPL`) opens the dashboard.

The default frontend API base is `http://127.0.0.1:5000/api`. If that is not reachable, set `VITE_API_URL=/api` (see [Environment Variables](#5-environment-variables)) so requests go through the Vite proxy.

## 7. Production Builds

Frontend:

```bash
cd frontend
npm run build      # outputs to frontend/dist
npm run preview    # serve the production build locally
```

Backend (from the `backend/` directory):

```bash
gunicorn --bind 0.0.0.0:$PORT --workers 2 --threads 4 --worker-class gthread --timeout 120 app:app
```

(`PORT` defaults to `5000` if unset.)

## 8. Deployment

### Render (backend)

`render.yaml` at the repository root defines the backend web service:

- Root Directory: `backend` (set in the Render dashboard).
- Build command: `pip install -r requirements.txt`
- Start command: `gunicorn --bind 0.0.0.0:$PORT --workers 2 --threads 4 --worker-class gthread --timeout 120 app:app`
- Health check path: `/api/health`
- Environment: `PYTHON_VERSION=3.12.10`, `PORT=10000`
- `ALLOWED_ORIGINS` must be set in the Render dashboard (it is declared as `sync: false`).

### Vercel (frontend)

`vercel.json` configures the Vite framework:

- Build command: `npm run build`
- Output directory: `dist`
- Install command: `npm install`
- Region: `iad1`

Set `VITE_API_URL` in the Vercel project settings (Environment Variables) to the deployed backend URL, e.g. `https://your-backend.onrender.com/api`. Note that `vercel.json` currently contains a placeholder value that should be replaced for real deployments.

## 9. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| `python` is not recognized / opens Microsoft Store | Windows Python stub | Use `py -3.12 -m venv .venv-local`, or the venv interpreter path (`backend\.venv-local\Scripts\python.exe`). |
| `npm` is not recognized | npm not on PATH or PowerShell execution policy | Use `npm.cmd` in PowerShell, or restart the terminal / use cmd. Node 20.19+/22.12+ is required. |
| Port 5000 or 5173 already in use | Another process holds the port | Stop that process, or set `PORT` for the backend / change the Vite port. |
| Browser shows CORS/network errors | Backend not running or `ALLOWED_ORIGINS` not set | Start the backend, and set `ALLOWED_ORIGINS` (production) or use `VITE_API_URL=/api` (Vite proxy). |
| Blank page or missing styles | Frontend dev server not running | Run `npm run dev` inside `frontend/`, then open `http://localhost:5173`. |
| Charts are missing / show "Demo Data" | Yahoo Finance unreachable or no internet | Check internet access. The app falls back to deterministic demo data (badges show `demo: true`). |
| TensorFlow install fails | 32-bit Python | Use 64-bit Python 3.12. |
| Backend restarts needed after editing `app.py` | Flask dev server has `debug=False` (no auto-reload) | Stop and restart `python app.py`. |
| Vite hot reload does not update | Files changed while server was started differently | Restart `npm run dev`. |

Additional notes:

- The backend runs without auto-reload (`debug=False`); restart it after editing `backend/app.py`.
- `backend/.venv` is a broken legacy environment; always use `.venv-local` (see [Backend Installation](#3-backend-installation)).
- Never commit `.env` files, virtual environments, `__pycache__`, or tokens.
