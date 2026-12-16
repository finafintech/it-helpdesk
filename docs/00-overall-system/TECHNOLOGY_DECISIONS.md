# Technology Decisions

## Confirmed baseline
| Area | Decision |
|---|---|
| Frontend framework | Nuxt 4 |
| UI framework | Vue 3 |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Component library | Nuxt UI 4 |
| Frontend state | Pinia where shared state is needed (not needed in the MVP; `useState` is enough) |
| Backend framework | NestJS 12 |
| Backend language | TypeScript |
| Architecture | Modular monolith for the MVP, with service boundaries kept in code |
| Database | PostgreSQL 17 |
| Local orchestration | Docker Compose |
| API style | REST, `/api/v1`; OpenAPI publication still pending |
| Future orchestration | Kubernetes-ready, not required for initial implementation |

## Implemented MVP decisions (2026-11-23)

| Area | Decision | Why | Consequence / migration impact |
|---|---|---|---|
| Service topology | One NestJS API with `auth`, `users`, `categories`, `issues`, `attachments` modules | Phase 1–2 have no scaling or ownership need that justifies six deployables | Split modules into services later if ownership or load requires it; module boundaries already follow business capabilities |
| ORM / query layer | Raw SQL through `pg`, no ORM | Small schema, explicit queries, no codegen step; Prisma/TypeORM add dependencies without solving a current problem | Revisit when schema churn or complex relations justify an ORM; keep SQL in the service layer |
| Validation | Zod schemas parsed in controllers/services | One small dependency, explicit runtime validation at every trust boundary | DTO decorators can be adopted if OpenAPI generation becomes a requirement |
| Auth | Local email/password, scrypt hashes, signed JWT (8h) | No identity provider is available yet | Replace with SSO/OIDC later; API already resolves the user from the token and database on each request |
| Roles | Single role per user: `requester`, `agent`, `admin` | Matches initial release; vendor access is Phase 3 | Add `vendor` and a vendor organization relation when vendor workflows start |
| Frontend rendering | Nuxt SPA (`ssr: false`) with runtime `apiBase` | API is a separate origin; avoids SSR-to-browser URL split for the internal tool | Enable SSR later by proxying the API or adding a server-side client |
| File storage | Local disk volume, randomized stored names, authorized download endpoint | Keeps the MVP self-contained | Move to private object storage for multi-instance or production deployment |
| Jira integration | Per-project settings in `project_jira_settings`; tokens encrypted with AES-256-GCM using `JIRA_ENCRYPTION_KEY`; REST API v2; optional checkbox on issue creation | Different projects have separate Jira instances/tokens; failures must not lose the local issue | Supports Jira Cloud (basic) and Server/DC (bearer). Move to a queue/outbox if Jira latency or retries become a problem |
| Public link workflow | One ticket link per issue with three stages (intake → waiting → vendor), random 32-byte token stored as SHA-256 hash plus encrypted copy; no sign-in | One URL is easier for the helpdesk to manage and forward; vendor actions stay disabled until an agent enables them | Starts at 7 days, extended to 30 when vendor access is enabled. Anyone with the link can use the currently enabled stage, so links must be shared privately; add rate limiting before public exposure |
| Migrations | SQL files applied by the PostgreSQL container on first start | Sufficient for a fresh demo database | Introduce a migration tool before shared environments; do not edit an initialized production database |
| Tests | API unit tests with `node:test`; manual API/browser smoke checks | Covers workflow transitions, access rules and password hashing | Add automated API integration and browser E2E tests in CI |

## Still to decide
- Authentication provider / SSO and production session strategy.
- API gateway or reverse proxy.
- Object storage provider.
- Message broker, if notifications need asynchronous delivery.
- Logging, metrics, tracing and monitoring stack.
- CI/CD platform and production hosting.
- OpenAPI generation and Swagger UI.

## Decision record template
For each change, record: date, context, options considered, decision, consequences, and migration impact.
