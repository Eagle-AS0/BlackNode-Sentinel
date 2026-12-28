# BlackNode Sentinel — Frontend

React 18 SPA (Create React App / react-scripts 5), served in production by nginx on port **3000**, which proxies `/api` and `/socket.io` to the backend. Every page renders **live API data** — there is no mock dataset in the production bundle.

## Run locally
```bash
npm ci
npm start          # dev server; API base URL = REACT_APP_API_URL or /api
npm run build      # production build → build/ (what the Dockerfile serves)
```
For local backend integration, either run the full Docker stack (nginx proxies `/api`) or start the backend on :5004 and set `REACT_APP_API_URL=http://localhost:5004/api`.

## Layout
```
src/App.jsx                 routes (public landing/auth flows + protected SOC pages)
src/context/AuthContext.jsx stable axios client; memory-only access token; silent refresh via httpOnly cookie; single-flight 401 refresh+retry
src/components/             Navbar (sidebar), PrivateRoute, PageShell (shared layout/tokens)
src/pages/                  Landing · Login · Register · Forgot/ResetPassword · Dashboard · Applications · Events · ThreatIntel · Network · Settings · Profile · Reports · Privacy/Terms
src/hooks/useAuth.js        context hook
```

## Behavior notes
- The access token lives **only in memory** (never `localStorage`); the refresh token is an httpOnly cookie set by the backend. On load the app silently refreshes; expired sessions redirect to login through the route guard.
- Dashboard subscribes to the org-scoped `security-event` socket with a 30 s REST polling fallback.
- Agent keys are displayed only when the backend returns them (create/rotate responses) and masked otherwise.
- Tailwind is configured (`tailwind.config.js`, PostCSS) but most layout uses inline style tokens in `PageShell` for consistency with the original design system.

Docs: [`../README.md`](../README.md) · [`../docs/API.md`](../docs/API.md) · [`../docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md).
