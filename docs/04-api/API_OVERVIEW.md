# API Overview

## Standards
- REST over HTTPS in deployed environments; local development uses HTTP.
- All routes are under `/api/v1`.
- JSON request/response bodies; multipart for uploads.
- Server-side validation with Zod; NestJS returns `400` with a message array for invalid input.
- Pagination/filtering is implemented for the issue list.
- Authorization is enforced by a global JWT guard plus role checks.
- Error shape: NestJS default `{ statusCode, message, error }`.
- OpenAPI generation / Swagger UI is **not implemented yet**; this document and the controllers are the current contract.

## Authentication
Send `Authorization: Bearer <token>` on every endpoint except `POST /auth/login` and `GET /health`.
Tokens expire after 8 hours. Login is throttled to 5 failed attempts per IP+email per 15 minutes (in memory).

## Implemented endpoints
| Method | Path | Roles | Purpose |
|---|---|---|---|
| GET | `/health` | Public | API + database health check |
| POST | `/auth/login` | Public | Email/password login, returns token + user |
| GET | `/auth/me` | Any authenticated | Current user |
| GET | `/users/assignable` | Agent, Admin | Active agents/admins for assignment |
| GET | `/categories` | Any authenticated | Active categories; filter with `project=digital\|cbs\|bpc`; admin may pass `includeInactive=true` |
| POST | `/categories` | Admin | Create category for a project |
| PATCH | `/categories/:id` | Admin | Update name/description/active flag |
| GET | `/projects` | Any authenticated | Projects with their environments; admin may pass `includeInactive=true` |
| POST | `/projects/:project/environments` | Admin | Create an environment for a project |
| PATCH | `/projects/environments/:id` | Admin | Rename or activate/deactivate an environment |
| GET | `/issues` | Any authenticated | Paged issue list, scoped by role |
| POST | `/issues` | Any authenticated | Create issue; optionally post to Jira |
| GET | `/issues/:id` | Any authenticated | Detail + attachments + history, scoped by role |
| PATCH | `/issues/:id` | Any authenticated | Field update; status/assignee are agent/admin only |
| POST | `/issues/:issueId/attachments` | Issue editors | Upload one file (`file` field, max 10 MB) |
| GET | `/issues/:issueId/attachments/:attachmentId/download` | Issue viewers | Authorized file download |
| GET | `/jira/availability` | Any authenticated | Which projects have an enabled Jira connection |
| GET | `/jira/settings` | Admin | Per-project Jira settings; tokens are never returned |
| PUT | `/jira/settings/:project` | Admin | Create or update a project's Jira connection |
| POST | `/issues/intake` | Agent, Admin | Create a draft ticket and return its ticket link |
| POST | `/issues/:id/share-link` | Agent, Admin | Get/create the same ticket link (or a new one after expiry; `?new=true` revokes and replaces it on draft or submitted tickets) |
| PATCH | `/issues/:id/vendor-access` | Agent, Admin | Enable vendor access on the same ticket link |
| GET | `/public/ticket/:token` | Public | Stage-aware share data: intake / waiting / vendor |
| POST | `/public/ticket/:token/intake` | Public | Submit the intake form; single submission |
| POST | `/public/ticket/:token/notes` | Public | Add a vendor investigation note (vendor access required) |
| PATCH | `/public/ticket/:token/status` | Public | Move the ticket to In Review / In Progress / Resolved |
| GET | `/public/ticket/:token/attachments/:id/download` | Public | Download an attachment (vendor access required) |

## Public magic links
**One ticket, one link.**
- `POST /issues/intake` accepts `{ requesterId, subject }`; returns `{ issueId, path, expiresAt }`. The issue is created with status `draft` and description empty.
- `POST /issues/:id/share-link` returns the active ticket link (creating one if needed). `POST /issues/:id/share-link?new=true` revokes the active link and creates a fresh 7-day requester link with vendor access off; it is rejected unless the ticket is still `draft` or `submitted`. `PATCH /issues/:id/vendor-access` enables vendor actions on that same link and extends expiry to 30 days.
- `GET /public/ticket/:token` returns a `stage`: `intake` (draft), `waiting` (submitted, vendor access off), or `vendor` (vendor access on, with comments and allowed statuses).
- Public endpoints are unauthenticated and scoped by the token. Intake can be submitted only once. Vendor endpoints return `403` until an agent enables vendor access.
- Public responses exclude internal history, assignee, requester email and Jira data.

## Jira fields on issues
Create accepts `createInJira: true | false` (default `false`). When true, the project must have an enabled Jira connection; otherwise the API returns `400`.
Issue responses include `jiraIssueKey`, `jiraIssueUrl`, `jiraSyncStatus` (`not_requested`, `pending`, `synced`, `failed`), `jiraSyncError` and `jiraSyncedAt`.

Jira settings payload: `{ baseUrl, projectKey, issueType, authType, email?, apiToken?, isEnabled }`.
- `authType`: `basic` (email + API token) or `bearer` (personal access token).
- `apiToken` may be omitted on update to keep the existing token.
- Tokens are encrypted at rest; `GET /jira/settings` returns only whether a connection is configured.

## Issue list query
`GET /issues?search=&status=&priority=&environment=&project=&categoryId=&page=1&pageSize=20`

- `search` matches subject, description, or reference (case-insensitive).
- `environment` is `production` or `uat`; `project` is `digital`, `cbs`, or `bpc`.
- `page` starts at 1; `pageSize` is capped at 100.
- Response: `{ data: Issue[], page, pageSize, total }`.
- Requesters are always restricted to `requester_id = current user`, regardless of query parameters.

## Issue payloads
Create: `{ subject, description, categoryId, priority, environment, project }`.
Update accepts any of: `subject`, `description`, `categoryId`, `priority`, `environment`, `project`, `status`, `assigneeId` (nullable), `cancelReason`.
- Moving an issue to `cancelled` requires `cancelReason` (5–1,000 characters); the reason is stored on the status-change history row.
- Issues in `resolved` or `cancelled` status are locked: updates and attachment uploads return `403`.
- `categoryId` must be active and belong to the issue's `project`.
- `environment` must be an active environment of the issue's `project`.
- Requesters may only update their own issue while status is `submitted`, and may not send `status` or `assigneeId`.
- Status transitions follow `docs/00-overall-system/ISSUE_WORKFLOW.md`.
- Invalid/inactive category or non-agent assignee returns `400`.
- Unauthorized resource access returns `404` for requesters (existence is hidden) and `403` for forbidden actions.

## Attachment rules
Allowed types: PNG, JPEG, WebP, GIF, PDF, TXT, LOG, CSV, ZIP, DOCX, XLSX. Both declared MIME type, extension and (where applicable) file signature are checked. Downloads are sent as attachments with `X-Content-Type-Options: nosniff`.

## Cross-service communication
The MVP is one API process; there are no internal service calls yet. When services are split, document timeouts, retries, idempotency and correlation IDs here before introducing them.
