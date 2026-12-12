<!-- Introduces the event ticket booking application and its technology stack. -->
# Event Ticket Booking System
A full stack web application for managing events and booking event tickets

## Technology Stack

- React
- Node.js
- Express.js
- PostgreSQL
- Jest
- Supertest

## Continuous Deployment readiness

The repository currently has a CI workflow, but no frontend or backend hosting
provider or deployment configuration is defined. Neon is configured as the
PostgreSQL provider; it does not identify where the application is hosted. No
production deployment workflow should be added until the hosting platforms and
their deployment methods are confirmed.

Before configuring deployment, provide:

- The frontend and backend hosting providers, production project/service names,
  and public URLs.
- The provider-supported deployment action or CLI and the GitHub Actions
  credential secret name required by that method. Store the credential value
  only in GitHub Secrets or a protected `production` environment; never in this
  repository.
- The frontend production API URL for `VITE_API_BASE_URL`. This is a
  client-visible build setting, not a secret.
- The backend production values for `FRONTEND_ORIGIN` and `PORT`, plus secure
  runtime secret configuration for `DATABASE_URL` and `JWT_SECRET`.
- Confirmation of any production environment approval requirements and a
  separately reviewed database migration strategy. The CI/CD workflow must not
  run database migrations automatically without that strategy.

Once the providers are known, production deployment can be restricted to
`main`, depend on successful frontend and backend CI jobs, and use the selected
providers' documented deployment mechanism.
