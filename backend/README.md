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
database after the users migration.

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
  booking transaction locks the event row and checks availability and capacity.
- Event deletion is soft deletion so existing booking history remains intact.

## Browser authentication cookies

Successful login sets an HttpOnly `access_token` cookie with `SameSite=Lax` and
the `Secure` attribute in production. A separate signed `csrf_token` cookie is
readable by the frontend and must be echoed in `X-CSRF-Token` for
cookie-authenticated state-changing requests. Configure `FRONTEND_ORIGIN` to
the exact browser origin when it is not `http://localhost:5173`.
