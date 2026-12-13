<!-- Documents frontend setup and its secure authentication integration. -->
# React + Vite

## Authentication

The frontend talks to the backend using `VITE_API_BASE_URL` when specified.
Otherwise it uses `http://localhost:3000` during development and same-origin
`/api` requests in production. This variable contains only an API address,
never a JWT secret.

The backend stores the access JWT in an HttpOnly, SameSite=Lax cookie and adds
the Secure attribute in production. The frontend does not read or persist the
JWT. It sends requests with browser credentials enabled and mirrors the signed
CSRF cookie in the `X-CSRF-Token` header for state-changing requests.

For the Vercel deployment, `vercel.json` proxies `/api` to the Render backend
and serves the application for client-side routes. Set the Vercel project root
directory to `frontend` and remove `VITE_API_BASE_URL` from Vercel environment
variables so production requests use the proxy; redeploy after changes. Set
Render's `NODE_ENV` to `production` and `FRONTEND_ORIGIN` to the exact Vercel
origin. If the Render service URL changes, update the proxy destination.
Serve both services over HTTPS.

## Event synchronization

The admin create form publishes events immediately. Both event lists fetch
current data when opened, when the tab regains focus, and after event or
booking changes. Visible tabs also refresh every 60 seconds so changes from
other browsers become visible; hidden tabs refresh when shown again. Same-origin
tabs use `BroadcastChannel` when available. Overlapping refreshes are
coalesced, and an unresponsive listing request times out with a retry option.
Posters come from the event's stored Cloudinary URL, and seat availability
comes from the backend's capacity and tickets-sold fields.

## Styling with Tailwind CSS

Tailwind CSS 4.3.5 is integrated through the official Vite plugin in
`vite.config.js` and imported in `src/index.css`. Tailwind v4 scans the source
automatically, so no separate Tailwind config file is required.

Use utilities directly in JSX, for example:

```jsx
<button className="rounded-xl bg-violet-700 px-4 py-2 text-white hover:bg-violet-800">
  Save
</button>
```

Reusable admin patterns such as `tw-admin-control` and `tw-admin-surface` are
defined with `@apply` in `src/index.css`. Reuse those patterns or add utilities
as needed; keep component CSS for complex styles and responsive behavior that
is clearer as a dedicated rule.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
