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

For a new database, apply migrations `001` through `006` in order.
Migration `005_add_event_posters.sql` adds nullable poster references;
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
- Browse Events displays upcoming, available events, including sold-out
  events. Cards link to event details, where booking is disabled when sold
  out. Seat availability is derived from capacity and tickets sold.
- `GET /api/events` requires authentication and lists upcoming, published,
  non-deleted events. `GET /api/events/search` requires authentication and
  accepts `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`,
  and `maxPrice` filters. Dates are inclusive UTC calendar dates in
  `YYYY-MM-DD` format. `GET /api/events/:eventId` remains public and
  returns published, non-deleted event details.
- `POST /api/events`, `PATCH` or `PUT /api/events/:eventId`,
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
- `POST /api/events/:eventId/book` accepts `{ "tickets": 2 }` and uses the
  same USER authorization, CSRF protection, and booking transaction.
- `POST /api/bookings/:id/cancel` requires an authenticated `USER` and, for
  cookie authentication, a valid CSRF token. A user can cancel only their own
  confirmed booking before the event starts. Cancellation and inventory
  restoration occur in one transaction; cancelled bookings remain in API
  history but are hidden in My Bookings.
- Event deletion is soft deletion so existing booking history remains intact.
  Archived events retain their poster references. Replaced or failed-save
  posters are deleted only after checking for other event references, including
  archived events; poster-reference writes and cleanup use PostgreSQL advisory
  locks to coordinate concurrent API requests. A disconnected client after an
  upload can still leave an unattached Cloudinary asset.

The optional PostgreSQL integration tests run only when `TEST_DATABASE_URL`
points to an isolated test database. Run `npm test` from the backend directory.
The tests use temporary tables or an isolated schema and roll back their data;
Cloudinary operations are mocked. Without that variable they are skipped.

## Database rollback for previous payment integration

Migrations `007` and `008` are retained as historical records for databases
where they were applied. Migration `009` is not present in this repository;
check the deployment's migration history rather than assuming it was applied.
Do not apply these payment migrations on a new database. The prepared
`010_remove_payment_schema.sql` is **not applied automatically**. Before
running it, stop all old application instances and any payment worker or cron
job, back up the database, and test the migration on a copy.

The migration confirms existing pending bookings without changing their held
seats, maps previously expired bookings to cancelled, restores the original
booking status constraint and default, and removes the payment tables and
reservation columns. It aborts without changing data if any payment, refund,
order, or webhook records exist; those records require reconciliation and
archival before considering removal. It does not delete bookings or change
event inventory or identity sequences. Review and approve it separately
before execution. Until it runs, old pending bookings retain their stored
status and require attention; new bookings are confirmed immediately.

## Plan for globally unique event codes

The current index enforces case-insensitive, trimmed uniqueness only for
non-deleted events. The audited database contained three duplicate groups when
archived events were included. No records have been changed. Before enforcing
global uniqueness:

1. Back up the database and review duplicates with a read-only query grouping
   by `LOWER(BTRIM(event_code))`, including event IDs and deletion status.
2. Decide and approve which event codes should change. Booking relationships
   use event IDs, but external references to event codes may need updating.
3. Test the chosen mapping and global unique index on a database copy. During
   a maintenance window, prevent concurrent event writes, apply only the
   approved mapping transactionally, recheck duplicates, and replace the
   partial index with a global unique index.
4. Verify event management and booking history after the change. Do not
   execute this plan without separate approval.

## Browser authentication cookies

Successful login sets an HttpOnly `access_token` cookie with `SameSite=Lax` and
the `Secure` attribute in production. A separate signed `csrf_token` cookie is
readable by the frontend and must be echoed in `X-CSRF-Token` for
cookie-authenticated state-changing requests. Configure `FRONTEND_ORIGIN` to
the exact browser origin when it is not `http://localhost:5173`. Default Vercel
and Render domains are cross-site; `SameSite=Lax` cookies and the readable CSRF
cookie may not work across those domains. The Vercel configuration proxies
API requests through the frontend origin; deploy that configuration and verify
login and CSRF-protected requests after deployment.
