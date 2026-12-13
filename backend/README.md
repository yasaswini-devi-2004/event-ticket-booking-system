<!-- Documents backend setup and the controlled first-admin initialization process. -->
# Backend admin initialization

The public registration endpoint only creates `USER` accounts. Create the first
`ADMIN` account from the backend using the one-time initialization script.

The backend must have a valid Neon `DATABASE_URL` in `backend/.env`. From the
`backend` directory, collect credentials into temporary process environment
variables and run the script. In PowerShell:

```powershell
$env:ADMIN_NAME = Read-Host "Admin name"
$env:ADMIN_EMAIL = Read-Host "Admin email"
$securePassword = Read-Host "Admin password" -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    npm run admin:init
} finally {
    Remove-Item Env:ADMIN_NAME, Env:ADMIN_EMAIL, Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $securePassword.Dispose()
}
```

The script validates the credentials, hashes the password with bcrypt, and uses
a PostgreSQL transaction-level advisory lock to ensure only one initializer
can create the first admin. It refuses to run if any `ADMIN` already exists or
if the email belongs to an existing account. It does not print passwords,
password hashes, or JWT secrets. Do not store `ADMIN_PASSWORD` in source
control, frontend configuration, or a persistent `.env` file.

## Event and booking API

Apply `database/migrations/002_create_events_and_bookings.sql` to the Neon
database after the users migration. Apply subsequent numbered migrations in
order. Migration `005_add_event_posters.sql` adds nullable poster references;
existing events remain valid without an image. Apply
`006_add_booking_status.sql` before deploying booking history: it marks existing
bookings as `CONFIRMED` and allows `CANCELLED` records to remain in history.

Event posters are stored in Cloudinary, not in PostgreSQL. Configure the
backend environment with `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and
`CLOUDINARY_API_SECRET`. Keep these values server-side and out of source
control. Admins upload JPG/JPEG, PNG, or WebP posters up to 5 MB; public event
responses include `poster_url` when a poster exists.

- The admin create form publishes new events immediately. The API itself
  retains its existing default of unpublished when `isPublished` is omitted.
- Browse Events loads the public API and displays upcoming, available events
  with remaining seats. Seat availability is derived from the event's
  database capacity and tickets sold.
- `GET /api/events` and `GET /api/events/:eventId` are public and return only
  published, non-deleted events.
- `POST /api/events`, `PATCH /api/events/:eventId`,
  `PATCH /api/events/:eventId/availability`, and
  `DELETE /api/events/:eventId` require an `ADMIN` token.
- Event create/update bodies use `title`, `description`, `venue`, `startsAt`,
  `endsAt`, `ticketPrice`, `capacity`, `isPublished`, and `isAvailable`.
  Availability changes use `{ "isAvailable": true|false }`.
- `POST /api/bookings` and `GET /api/bookings/me` require an authenticated
  `USER` token. Booking creation accepts only `eventId` and `quantity`; the
  booking owner always comes from the authenticated database user. The
  booking transaction locks the event row, checks availability and capacity,
  and saves the event's price at booking time. Booking history includes the
  stored status and event poster, category, and visibility. No payment
  processing is performed.
- `POST /api/bookings/:id/cancel` requires an authenticated `USER` and, for
  cookie authentication, a valid CSRF token. A user can cancel only their own
  confirmed booking before the event starts. Cancellation and inventory
  restoration occur in one transaction; cancelled bookings remain in history.
- Event deletion is soft deletion so existing booking history remains intact.
  Archived events retain their poster references. Replaced or failed-save
  posters are deleted only after checking for other event references, including
  archived events; poster-reference writes and cleanup use PostgreSQL advisory
  locks to coordinate concurrent API requests. A disconnected client after an
  upload can still leave an unattached Cloudinary asset.

The optional PostgreSQL integration test runs only when `TEST_DATABASE_URL` is
set. Use a test database and run `npm test -- src/tests/eventIntegration.test.js`
from the backend directory. It uses temporary tables and rolls back its data;
Cloudinary operations are mocked. Without that variable the test is skipped.

## Browser authentication cookies

Successful login sets an HttpOnly `access_token` cookie with `SameSite=Lax` and
the `Secure` attribute in production. A separate signed `csrf_token` cookie is
readable by the frontend and must be echoed in `X-CSRF-Token` for
cookie-authenticated state-changing requests. Configure `FRONTEND_ORIGIN` to
the exact browser origin when it is not `http://localhost:5173`.
