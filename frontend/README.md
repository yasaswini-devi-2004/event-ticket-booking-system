<!-- Documents frontend setup and its secure authentication integration. -->
# React + Vite

## Authentication

The frontend talks to the backend using `VITE_API_BASE_URL`. It defaults to
`http://localhost:3000`; this variable contains only the API address, never a
JWT secret.

The backend stores the access JWT in an HttpOnly, SameSite=Lax cookie and adds
the Secure attribute in production. The frontend does not read or persist the
JWT. It sends requests with browser credentials enabled and mirrors the signed
CSRF cookie in the `X-CSRF-Token` header for state-changing requests.

For deployments, configure the backend `FRONTEND_ORIGIN` to the exact frontend
origin and serve the frontend and API over HTTPS.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
