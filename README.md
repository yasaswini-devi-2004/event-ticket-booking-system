# Event Ticket Booking System

A React and Express application for managing events and booking tickets with
PostgreSQL. Admins manage events and optional Cloudinary posters; users browse
events, book available tickets, and view their bookings. Bookings are
confirmed directly without a payment gateway.

## Local setup

1. Install a supported Node.js version, npm, and access to a PostgreSQL
   database. The backend connection requires TLS with certificate validation.
2. For a **new, empty** database, apply the backend migrations `001` through
   `006` in numerical order using a PostgreSQL client. Do not apply migrations
   again to an existing database; first check its migration history and schema.
   The payment-era migrations `007`, `008`, and the prepared rollback `010`
   need separate review; see [backend/README.md](backend/README.md).
3. Create `backend/.env` with `DATABASE_URL` and a strong `JWT_SECRET`. Set
   `FRONTEND_ORIGIN` if the frontend is not at `http://localhost:5173`.
   Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
   `CLOUDINARY_API_SECRET` to enable poster uploads. Keep these values
   private and never commit the file.
4. In `backend`, run `npm ci` followed by `npm run dev`. The default port is
   `3000`. To create the first admin, follow the controlled initialization
   instructions in [backend/README.md](backend/README.md).
5. In `frontend`, run `npm ci` followed by `npm run dev`. If the backend is
   not at `http://localhost:3000`, set `VITE_API_BASE_URL` in the frontend's
   local environment. This value is public; do not put secrets in frontend
   environment variables.

###To access the admin dashboard use the credentials 
###  Email : lakshmi@gmail.com
###  Password : Ramkanha03

The Vercel configuration proxies `/api` to Render so authentication and CSRF
cookies remain same-origin. Remove `VITE_API_BASE_URL` from Vercel environment
variables and redeploy to use that proxy. See
[frontend/README.md](frontend/README.md) for deployment details.

## Tests

Run `npm test` in `backend`, and `npm run test:run`, `npm run lint`, and
`npm run build` in `frontend`. Database integration tests require a separate
isolated `TEST_DATABASE_URL` and are skipped otherwise. See
[TEST_REPORT.md](TEST_REPORT.md) for the latest audit results.

## Assessment submission items

- Screenshots of the running application still need to be supplied.
- The complete, unedited AI conversation history must be exported by the user
  if required by the assessment; the available repository does not establish
  that a complete export exists.
- Check the assessment receipt date and submission deadline against the Git
  history. Existing commits do not all contain co-author trailers; history
  has not been rewritten.

## My AI Usage

AI assistance was used during development and this assessment audit. The
author should add their own accurate reflection on how they used AI, what they
verified, and what they learned before submission.
