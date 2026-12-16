# Security Overview

## Trust boundaries
- Browser (untrusted input) → NestJS API.
- API → PostgreSQL.
- API → local attachment volume.
- Login endpoint → credential verification.

The API is the only component trusted to enforce access rules. The Nuxt UI hides actions but is not a security boundary.

## Implemented controls
- **Authentication:** scrypt password hashes (`scrypt$salt$hash`), signed JWT with 8-hour expiry, user reloaded from the database on every authenticated request so deactivation/role changes apply immediately.
- **Authorization:** global JWT guard; role guards for agent/admin operations; requester scoping on list/detail/download; issue existence hidden with `404` from requesters.
- **Input validation:** Zod schemas for login, categories, issue list queries and issue create/update; request size handled by NestJS defaults and a 10 MB upload cap.
- **SQL injection:** all query values are parameterized; no string interpolation of user data.
- **File uploads:** allow-list of extensions/MIME types, file-signature checks where meaningful, random stored names, storage outside the web root, authorized download only, `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`.
- **Login abuse protection:** in-memory throttle, 5 failed attempts per IP+email per 15 minutes. Single-process only.
- **Secrets:** environment variables only; `.env` ignored; `.env.example` contains placeholders/demo values.
- **Error handling:** failed database writes roll back transactions; clients receive status codes without internal details.
- **Audit trail:** `issue_history` records who changed what and when for issue creation, field updates, status changes, assignment and attachments.
- **Jira integration:** settings are admin-only; API tokens are encrypted at rest with AES-256-GCM (key from `JIRA_ENCRYPTION_KEY`) and never returned by the API. Outbound requests use the configured Jira base URL; Jira errors are stored for the issue and do not expose the token.
- **Public magic links:** one random 32-byte ticket token; only its SHA-256 hash is stored for lookup, plus an AES-GCM encrypted copy for re-display to the helpdesk. The same link moves through intake → waiting → vendor stages; vendor access must be enabled by an agent/admin. Intake is single submission and expires in 7 days; enabling vendor access extends the link to 30 days. Generating a new link revokes the previous one. Public endpoints expose only issue fields needed by that stage and never internal history, assignee, requester email or Jira data.
- **Passwords/tokens:** never logged by application code.

## Known gaps before a shared deployment
- HTTPS termination and secure cookie flags (the MVP token is stored in a client-readable cookie).
- Centralized rate limiting and abuse protection at the edge.
- OpenAPI/Swagger UI generation and automated security/API tests in CI.
- Vendor data isolation (vendor role is not implemented yet).
- Object storage with private ACLs instead of a local volume.
- Log retention, alerting, dependency/image scanning and backup/restore drills.
- A migration tool and reviewed production migrations.
- Admin actions on categories are not written to a separate audit log; only issue-related changes are traced.
