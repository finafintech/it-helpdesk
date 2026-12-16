# Table Definitions

Implemented schema: `apps/api/db/001_schema.sql`. Seed data: `apps/api/db/002_seed.sql`.
All tables are currently owned by the single NestJS API service. Timestamps use `timestamptz`. Primary keys are `bigserial`/`serial`; issue references are derived as `'ISS-' || lpad(id::text, 6, '0')`.

## users
| Column | Type | Rules |
|---|---|---|
| id | bigserial | PK |
| email | text | not null, unique, compared case-insensitively by login |
| name | text | not null |
| password_hash | text | not null, scrypt format `scrypt$salt$hash` |
| role | text | not null, check: requester / agent / admin |
| is_active | boolean | not null, default true; inactive users cannot sign in |
| created_at | timestamptz | not null, default now() |

## categories
| Column | Type | Rules |
|---|---|---|
| id | serial | PK |
| name | text | not null, 2–80 characters |
| project | text | not null, default `digital`; `digital` / `cbs` / `bpc` |
| description | text | nullable, max 500 characters |
| is_active | boolean | not null, default true |
| created_at | timestamptz | not null, default now() |

Unique per `(project, name)`. No hard delete: issues keep a valid category foreign key.

## project_environments
| Column | Type | Rules |
|---|---|---|
| id | serial | PK |
| project | text | not null; digital/cbs/bpc |
| key | text | not null, unique per project, generated from the name |
| name | text | not null, shown in issue forms |
| is_active | boolean | not null, default true |
| created_at | timestamptz | not null, default now() |

## issues
| Column | Type | Rules |
|---|---|---|
| id | bigserial | PK; exposed as `ISS-000001` |
| subject | text | not null, 5–200 characters |
| description | text | not null, 10–10,000 characters |
| category_id | integer | not null, FK categories(id) |
| priority | text | not null, default `medium`; low/medium/high/critical |
| environment | text | not null, default `production`; environment key from project_environments |
| project | text | not null, default `digital`; digital/cbs/bpc |
| status | text | not null, default `submitted`; draft/submitted/in_review/in_progress/waiting/resolved/closed/cancelled |
| requester_id | bigint | not null, FK users(id) |
| assignee_id | bigint | nullable, FK users(id); must be an active agent/admin |
| created_at | timestamptz | not null, default now() |
| updated_at | timestamptz | not null, default now(); set on every update |
| resolved_at | timestamptz | nullable; set when entering resolved |
| closed_at | timestamptz | nullable; set when entering closed |
| jira_issue_key | text | nullable; Jira key returned after a successful post |
| jira_issue_url | text | nullable; Jira browse URL |
| jira_sync_status | text | not null, default `not_requested`; not_requested/pending/synced/failed |
| jira_sync_error | text | nullable; last Jira error, truncated to 500 characters |
| jira_synced_at | timestamptz | nullable; set when Jira posting succeeds |

Indexes: status, requester_id, assignee_id, category_id, created_at DESC.

## issue_history
| Column | Type | Rules |
|---|---|---|
| id | bigserial | PK |
| issue_id | bigint | not null, FK issues(id) ON DELETE CASCADE |
| actor_id | bigint | nullable, FK users(id) |
| action | text | created / intake_created / submitted_via_link / updated / status_changed / vendor_status_changed / assigned / attachment_added / jira_linked / jira_sync_failed |
| field | text | changed field for update events |
| from_value | text | previous value, nullable |
| to_value | text | new value, nullable |
| reason | text | cancellation reason, set on the status_changed row to `cancelled` |
| created_at | timestamptz | not null, default now() |

Index: `(issue_id, created_at)`.

## attachments
| Column | Type | Rules |
|---|---|---|
| id | bigserial | PK |
| issue_id | bigint | not null, FK issues(id) ON DELETE CASCADE |
| filename | text | original display name, sanitized and capped at 200 characters |
| stored_name | text | not null, unique; random UUID + validated extension on disk |
| mime_type | text | not null; whitelisted |
| size_bytes | integer | not null; max 10 MB |
| uploaded_by | bigint | nullable, FK users(id) |
| created_at | timestamptz | not null, default now() |

Index: issue_id. Binaries are stored outside PostgreSQL (local volume in the MVP).

## project_jira_settings
| Column | Type | Rules |
|---|---|---|
| project | text | PK, check: digital / cbs / bpc; one row per project |
| base_url | text | not null; Jira base URL, trailing slash removed |
| project_key | text | not null; Jira project key |
| issue_type | text | not null, default `Task` |
| auth_type | text | not null, default `basic`; basic / bearer |
| auth_email | text | nullable; required for basic authentication |
| api_token_encrypted | text | not null; AES-256-GCM payload (`iv.tag.ciphertext`, base64) |
| is_enabled | boolean | not null, default true |
| updated_at | timestamptz | not null, default now() |

Tokens are encrypted with `JIRA_ENCRYPTION_KEY` (32 bytes) and are never selected by client-facing queries.

## share_links
| Column | Type | Rules |
|---|---|---|
| id | bigserial | PK |
| issue_id | bigint | not null, FK issues(id) ON DELETE CASCADE |
| kind | text | not null, default `ticket`; legacy values requester/vendor allowed |
| token_hash | text | not null, unique; SHA-256 of the raw 32-byte token |
| token_encrypted | text | nullable; AES-256-GCM copy so the helpdesk can re-copy the same link |
| vendor_enabled | boolean | not null, default false; enables vendor stage on the same link |
| expires_at | timestamptz | not null; draft +7 days, submitted/vendor +30 days |
| used_at | timestamptz | nullable; set when the requester submits |
| revoked_at | timestamptz | nullable; set when a new ticket link is generated |
| created_by | bigint | nullable, FK users(id) |
| created_at | timestamptz | not null, default now() |

## issue_comments
| Column | Type | Rules |
|---|---|---|
| id | bigserial | PK |
| issue_id | bigint | not null, FK issues(id) ON DELETE CASCADE |
| author_name | text | not null; vendor-entered name |
| body | text | not null; investigation note |
| source | text | not null, default `vendor` |
| created_at | timestamptz | not null, default now() |

Index: `(issue_id, created_at)`.

## Retention and migration notes
- Issue history is retained for the life of the issue; no purge job exists.
- Attachments cascade with their issue. An orphan-file cleanup job is not implemented.
- The demo database is initialized from `db/*.sql` only on a fresh volume. Introduce a migration tool before shared or production environments.
