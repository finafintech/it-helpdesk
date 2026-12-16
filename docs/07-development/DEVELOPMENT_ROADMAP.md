# Development Roadmap

## Phase 0 — Discovery and decisions
Confirm workflows, roles, data ownership, ORM, authentication, storage, and deployment environment.

**Status: done for the MVP.** Decisions recorded in `TECHNOLOGY_DECISIONS.md`. Remaining product decisions are listed there and in `USER_ROLES_AND_PERMISSIONS.md`.

## Phase 1 — Foundation
Repository setup, Nuxt shell, NestJS service foundation, configuration, Docker Compose, CI checks.

**Status: mostly done.** Monorepo, Nuxt 4 shell, NestJS API foundation, environment handling, Docker Compose, health checks, unit tests and builds work. CI is not configured yet.

## Phase 2 — Initial issue workflow
Issue submission, list, detail, categories, attachments, and authorization.

**Status: done.** Submission, search/filter/pagination, detail, workflow transitions, history, admin categories, attachments, role-scoped access and the responsive UI are implemented. See the README for the exact scope.

## Phase 3 — Vendor and collaboration
Vendor access, assignment, comments, history, and notifications.

**Status: partially started.** Assignment, status history, public requester intake links and vendor links with notes/status updates are in place. Vendor accounts/organizations, requester attachments and notifications remain.

Next deliverables:
- Vendor organization + vendor user model and data isolation tests.
- Comments and internal notes with author visibility rules.
- Notification outbox/worker (decide whether a broker is justified).
- Email delivery configuration and templates.

## Phase 4 — Reporting and operations
Dashboard, reports, monitoring, backups, and operational hardening.

Next deliverables:
- Issue counts by status/priority/category and simple trend charts.
- Structured logs with correlation ids; metrics and alerting.
- Automated backups and a tested restore procedure.
- OpenAPI generation + Swagger UI, and automated API/browser E2E tests in CI.
- Replace local disk attachments with private object storage.

## Phase 5 — Scale and evolve
Measure bottlenecks, optimize, and consider Kubernetes when operationally justified.

Do not split the API or introduce Kubernetes before load, team ownership, or availability requirements justify the operational cost.

For every phase define scope, dependencies, deliverables, tests, and acceptance criteria.
