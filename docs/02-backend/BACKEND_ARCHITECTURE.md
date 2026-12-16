# Backend Architecture

## Stack
NestJS 12 + TypeScript, REST APIs under `/api/v1`, PostgreSQL 17 accessed through `pg`, Zod validation, JWT auth, Docker image.

## Implemented shape
The MVP is one NestJS process with clear business modules. This keeps Phase 1–2 simple while preserving boundaries for a later service split.

```
apps/api/src/
  main.ts                 bootstrap, global prefix, CORS, shutdown hooks
  config.ts               environment loading + required values
  app.module.ts           module wiring, global guards
  app.controller.ts       health endpoint
  database/               pg pool + transaction helper
  auth/                   login, JWT guard, roles guard, scrypt hashing
  users/                  assignable users endpoint
  categories/             category CRUD (admin writes)
  issues/                 issue CRUD, workflow rules, history, access rules
  attachments/            validated upload + authorized download
```

## Cross-cutting concerns
- **Validation:** Zod schemas parsed in services; invalid input returns `400` with field messages.
- **Authentication:** global `JwtAuthGuard`; `@Public()` opts out only for login and health.
- **Authorization:** global `RolesGuard` with `@Roles(...)`; requester scoping and resource checks live in the issue/attachment services.
- **Configuration:** required `DATABASE_URL` and `JWT_SECRET`; missing values fail at startup. Local `.env` is loaded when present.
- **Health:** `GET /api/v1/health` checks the database and returns `503` when unavailable.
- **Errors:** NestJS default JSON shape. No stack traces are returned to clients.
- **Transactions:** issue creation/update + history rows, and attachment insert + history, run in one transaction.
- **Migrations:** SQL files are applied by the PostgreSQL container on a fresh volume. A migration tool is still needed for shared environments.

## Data ownership
All tables are currently owned by this API service. When services are split, each table gets one owning service and other services use the API or agreed contracts; direct cross-service writes are not allowed.

## ORM decision
Raw SQL through `pg` for the MVP. See the decision record in `docs/00-overall-system/TECHNOLOGY_DECISIONS.md`.

## Tests
`npm test -w api` builds the API and runs `node:test` coverage for status transitions, requester issue visibility and password hashing. API integration/browser E2E suites are a next step (see roadmap).
