# Assessment audit test report

Commands were run against the current working tree:

| Check | Result |
| --- | --- |
| Backend `npm test -- --reporter=dot` | 167 passed, 4 skipped |
| Frontend `npm run test:run -- --maxWorkers=2 --reporter=dot` | 211 passed |
| Frontend `npm run lint` | Passed |
| Frontend `npm run build` | Passed |

The four skipped backend tests require an isolated `TEST_DATABASE_URL`:
fresh-schema initialization, payment-schema rollback, and two event/booking
PostgreSQL integration tests. No migration or rollback was executed on the
connected database. Live browser, real Cloudinary uploads, and production
deployment were not verified in this run.

Automated tests cover authentication, event management, booking and
cancellation, inventory, browsing, and poster handling with mocks where
applicable. They are not a substitute for end-to-end testing against an
isolated database and a configured deployment.

## Outstanding assessment and data decisions

- Global event-code uniqueness is not currently enforced for archived events.
  The audited database contained three duplicate-code groups. Existing codes
  were not changed.
- The connected database still contains the payment-era schema and pending
  bookings. The prepared rollback has not been executed.
- Screenshots, a complete AI conversation export, the author's personal AI
  reflection, and the assessment receipt date require user input.
