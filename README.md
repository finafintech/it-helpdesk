# IT Helpdesk & Issue Tracking System

A working MVP of the documented helpdesk blueprint: Nuxt 4 web app, NestJS REST API, PostgreSQL, and Docker Compose. The original blueprint documents live in `docs/`.

## What is implemented

- Email + password login with JWT sessions and server-side role checks.
- Three roles: requester, helpdesk agent, administrator.
- Issue submission, list, search, filters, pagination, and detail view.
- Dashboard table and summary-chart views (status, priority, project, category), sharing the same filters.
- Environment and project classification on every issue (`Production`/`UAT`, `Digital`/`CBS`/`BPC`) with list filters.
- Optional per-issue Jira posting, with a separate Jira connection/token for each project.
- Magic-link intake: agent opens a draft ticket, requester fills it without signing in, then a vendor link allows investigation notes and status updates.
- Issue workflow with validated status transitions and per-issue history (audit trail).
- Priority, category, assignee and status management by agents and admins.
- Requesters see only their own issues and can edit them while still submitted.
- File attachments with type/size validation, authorization-scoped download, and history entries.
- Admin category management (create, edit, activate/deactivate).
- Per-project incident records with a reference ID, related teams (Finance, Manager, Accounting, IT), start/end time, system and customer impact, per-area impact/scope assessment, loss cost, control/prevention notes, summary graphs, and DOCX export.
- Responsive, accessible UI with loading, empty, error and permission-aware states.

Vendor workflows, comments/notes, in-app notifications, reports and SLA timers are intentionally out of scope for this MVP (see `docs/07-development/DEVELOPMENT_ROADMAP.md`). Email notifications are covered below.

## Stack

| Area | Choice |
|---|---|
| Frontend | Nuxt 4, Vue 3, TypeScript, Tailwind CSS 4, Nuxt UI 4, Pinia not needed yet |
| Backend | NestJS 12, TypeScript, REST, `/api/v1` |
| Database | PostgreSQL 17, raw SQL via `pg` |
| Auth | JWT (8h), scrypt password hashing |
| Local runtime | Docker Compose (db + api + web) |

## Quick start (Docker)

Requirements: Docker with Compose v2.

```bash
cp .env.example .env      # then replace the demo secrets
docker compose up --build
```

- Web: http://localhost:3000
- API: http://localhost:3001/api/v1
- Health: http://localhost:3001/api/v1/health

Demo accounts (seeded on first database start):

| Role | Email | Password |
|---|---|---|
| Administrator | admin@example.com | Admin!@Fina67 |
| Helpdesk agent | agent@example.com | Agent123! |
| Requester | requester@example.com | Requester123! |

The database schema and seed data are loaded once, when the `db-data` volume is first created. To reset all local data: `docker compose down -v && docker compose up --build`.

If you have an existing database volume created before the environment/project fields were added, apply the small migration once:

```bash
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/003_environment_project.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/004_jira.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/005_share_links.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/006_single_share_link.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/007_history_reason.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/008_category_project.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/009_project_environments.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/010_projects.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/011_category_owner.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/012_pjowner_role.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/013_incidents.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/014_incident_related_teams.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/015_incident_prevention_notes.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/016_incident_impact_assessment.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/017_incident_report_fields.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/018_incident_share_links.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/019_incident_acknowledgements.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/020_incident_reference.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/021_app_settings.sql
docker compose exec -T db psql -U helpdesk -d helpdesk < apps/api/db/022_admin_password.sql
```

If host port 5432 is already in use, set `DB_PORT=5433` in `.env` and update the port in `DATABASE_URL` too.

## Export / import database

Create a portable SQL dump (schema + data) from the running compose database:

```bash
mkdir -p backups
docker compose exec -T db pg_dump -U helpdesk -d helpdesk \
  --no-owner --no-privileges --clean --if-exists \
  > "backups/helpdesk_$(date +%Y-%m-%d_%H%M).sql"
```

Restore into this or another Compose workspace (the dump drops and recreates the helpdesk tables, so use a dedicated database):

```bash
docker compose up -d db
docker compose exec -T db psql -U helpdesk -d helpdesk -v ON_ERROR_STOP=1 \
  < backups/helpdesk_YYYY-MM-DD_HHMM.sql
```

Restore into an existing PostgreSQL container:

```bash
docker exec -i <container> psql -U <user> -d <database> -v ON_ERROR_STOP=1 \
  < backups/helpdesk_YYYY-MM-DD_HHMM.sql
```

If the target requires a password:

```bash
docker exec -e PGPASSWORD='<password>' -i <container> psql -U <user> -d <database> \
  -v ON_ERROR_STOP=1 < backups/helpdesk_YYYY-MM-DD_HHMM.sql
```

Notes:
- `backups/` is ignored by Git because dumps contain password hashes and encrypted Jira tokens.
- The SQL dump does **not** contain uploaded attachment files (only their metadata). Copy the `uploads` volume/files separately if attachments exist.
- Encrypted Jira tokens rely on the Jira encryption key stored in `app_settings`. Include that table in database backups; if the key is lost, re-save each Jira token after setting a new key.

## Local development (API and web on the host)

```bash
cp .env.example .env
docker compose up -d db
npm install
npm run dev:api      # http://localhost:3001
npm run dev:web      # http://localhost:3000
```

The API loads the repository `.env` when it exists (Docker and production use real environment variables). Uploaded files go to `apps/api/uploads` by default.

## Ticket intake & vendor links

**One ticket, one link.** The same `/share/<token>` URL moves through three stages:

1. An agent or administrator clicks **Requester link** on the Issues page, chooses a requester and a working subject.
2. The API creates a **draft** ticket and returns its ticket link, valid for 7 days. Send it to the requester.
3. The requester opens the link without signing in, completes the description, category, priority, environment and project, and submits. The link then shows a **waiting** page instead of the form.
4. The agent opens the ticket and clicks **Vendor link**. This enables vendor access on the **same link** and extends its life to 30 days.
5. The vendor opens the same URL without signing in, reads the ticket, downloads attachments, adds investigation notes and moves the ticket through In Review / In Progress / Resolved.
6. The agent sees vendor notes and the status history in the ticket.

The link contains a random 32-byte token. Only its SHA-256 hash is stored for lookup, plus an encrypted copy so the helpdesk can copy the same link again. Generating a new link revokes the previous active one. Anyone with the link can use the stage that is currently open, so share it privately. Requester input is accepted only once; vendor access is disabled until an agent enables it.

## Jira integration

Each helpdesk project (`Digital`, `CBS`, `BPC`) can be connected to a different Jira project with its own credentials.

1. Sign in as an administrator and open **Jira projects**.
2. Set the **Jira encryption key**: paste 64 hex characters or a base64 32-byte key, or click **Generate key**. The key is encrypted before storage.
3. Configure each project: base URL, Jira project key, issue type, authentication (Basic = email + API token, Bearer = personal access token) and token. Leave the token blank later to keep the existing one.
4. When creating an issue, tick **Also create this issue in Jira**. The checkbox appears only when the selected project is configured and enabled.

The Jira call happens when the issue is submitted. If Jira is unavailable or rejects the request, the helpdesk issue is still saved and the failure is shown on the issue, with a `jira_sync_failed` history entry. Tokens are encrypted with AES-256-GCM and are never returned by the API.

## Email notifications

The API sends plain-text mail after these events:

- a ticket is created (requester gets a confirmation), including intake tickets submitted through a share link;
- a ticket is resolved or closed (requester gets the update);
- an incident is created (all active administrators and project owners get the alert).

Set the SMTP details in **Settings → Mail** while signed in as an administrator. The password is encrypted before storage and is never returned by the API. If no settings are saved, the API falls back to these `.env` / compose variables. `SMTP_HOST` is the only one required; leave it empty to disable mail. Mail failures are logged and never block the ticket or incident.

```bash
SMTP_HOST=smtp.example.com
SMTP_PORT=587            # 465 for implicit TLS
SMTP_SECURE=false        # true for port 465
SMTP_USER=helpdesk@example.com
SMTP_PASS=change-me
MAIL_FROM=Helpdesk <helpdesk@example.com>
APP_URL=https://helpdesk.example.com   # used for links in the mail
```

For Gmail use `smtp.gmail.com`, port 587, and an App Password. For Office 365 use `smtp.office365.com`, port 587.

## Scripts

| Command | Purpose |
|---|---|
| `npm run build` | Build API and web |
| `npm test` | Build the API and run unit tests (`node:test`) |
| `npm run dev:api` | NestJS watch mode |
| `npm run dev:web` | Nuxt dev server |
| `npm run compose:up` | Build and start the full stack |
| `npm run compose:down` | Stop the stack (keeps volumes) |

## Repository layout

```
apps/api/          NestJS API, SQL schema/seed, Dockerfile
apps/web/          Nuxt 4 app, Dockerfile
docs/              Product, architecture, API, database and security blueprint
docker-compose.yml PostgreSQL + API + web
```

## Security notes

- Authorization is enforced in the API, never only in the UI.
- Requesters get `404` for issues they may not see; categories and status transitions are validated server-side.
- Passwords are hashed with scrypt; JWTs expire after 8 hours.
- Login attempts are throttled in memory (single API instance). Move to a shared store before scaling out.
- Uploads are capped at 10 MB, restricted by extension/MIME and file signature, stored outside the web root, and served only through an authorized endpoint with `nosniff`.
- `.env` is ignored; `.env.example` contains placeholders and local demo values only.
- The API requires the shared `x-api-key` header when `API_HEADER_KEY` is set. The Nuxt server proxy adds it; the browser never receives or sends the key.

Known gaps before a shared deployment: TLS termination, secret management, OpenAPI generation/Swagger UI, centralized audit-log retention, rate limiting at the edge, object storage for attachments, database migrations tool, and automated end-to-end tests.

## Documentation

Start with `docs/00-overall-system/SYSTEM_OVERVIEW.md`. Implemented decisions are recorded in `docs/00-overall-system/TECHNOLOGY_DECISIONS.md`; API, database, role and deployment documents have been updated to match this MVP.
