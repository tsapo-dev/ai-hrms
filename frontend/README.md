# React + TypeScript + Vite

## Connecting to the backend

The frontend calls the FastAPI backend through `/api/v1`. During development, Vite proxies `/api` requests to `http://127.0.0.1:8000` by default, preserving the versioned path. Set `VITE_API_BASE_URL` to the backend API base path (default `/api/v1`). Override the proxy target with `API_PROXY_TARGET` in local configuration if needed.

Start the backend from `backend/` with the setup steps in [backend/README.md](../backend/README.md), then start the frontend from `frontend/`:

```powershell
npm run dev
```

The application header checks `GET /api/v1/health`. A healthy response has the shape `{ "status": "healthy", "application": "AI-HRMS" }`; this endpoint reports application health only and does not claim to verify Supabase connectivity. Supabase credentials remain server-side in backend configuration.

## Authentication

Copy `.env.example` to a local environment file and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the Supabase project's public client settings. A legacy `VITE_SUPABASE_ANON_KEY` value is also accepted. These are public frontend configuration values; never put a service-role key, database password, or private signing key in frontend configuration.

The frontend uses Supabase Auth for email/password sign-in, persistent session restoration, token refresh, and sign-out. Protected application routes wait for session restoration and redirect signed-out users to `/login`, preserving the intended destination. An authenticated Supabase account is not by itself proof of AI-HRMS application permissions; the FastAPI backend validates the user and permissions.

Protected FastAPI requests made through `apiFetch` retrieve the active session access token and send it as `Authorization: Bearer <access_token>`. A backend `401` clears the local Supabase session and returns the user to sign-in; a `403` is treated as an authorization denial and does not sign the user out. The health request remains public and sends no bearer token. Organisation and employee screens use read-only API requests; recruitment, attendance, leave, notifications, reports, and other business modules are not connected in this phase.

After authentication, the frontend loads `GET /api/v1/users/me`, `GET /api/v1/users/me/roles`, and `GET /api/v1/users/me/scopes`. The identity response provides the application user ID, nullable linked profile ID, and account status; role responses preserve `role_code` separately from `role_name`; scope responses preserve the database scope type and its returned IDs. This endpoint requires an active application account. The backend reports an unprovisioned, suspended, or disabled account as `403` without distinguishing those cases, so the frontend displays a shared access message. Employee number and employee display name are not returned by these current-user endpoints. Empty role/scope arrays are shown as empty assignments, while request failures remain errors.

Start the frontend with `npm run dev` from `frontend/`. Set the public Supabase variables in the local frontend environment before signing in.

Run the frontend authentication and API client tests with `npm test` from `frontend/`.

## Read-only organisation and employee views

Organisation lists use `GET /api/v1/organisation/clusters`, `GET /api/v1/organisation/sbus`, `GET /api/v1/organisation/departments`, and `GET /api/v1/organisation/positions`; the hierarchy view uses `GET /api/v1/organisation/structure`. These endpoints use `{ items, total, limit, offset }` for paginated lists; the hierarchy response is nested and unpaginated. Employee screens use `GET /api/v1/employees`, `GET /api/v1/employees/{profile_id}`, and `GET /api/v1/employees/{profile_id}/employment-history`. List filters and status values follow the backend request schema. The browser sends no organisation scope filters as a security boundary; backend RLS determines visible records. These screens make no create, update, or delete requests.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```
