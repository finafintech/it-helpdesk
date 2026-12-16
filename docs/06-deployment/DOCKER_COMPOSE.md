# Docker Compose

`docker-compose.yml` runs PostgreSQL, the NestJS API and the Nuxt web app.

## Services
| Service | Image / build | Port | Purpose |
|---|---|---|---|
| `db` | `postgres:17-alpine` | `${DB_PORT:-5432}` → 5432 | Database; runs `apps/api/db/*.sql` on a fresh volume |
| `api` | `apps/api/Dockerfile` | 3001 | NestJS API under `/api/v1` |
| `web` | `apps/web/Dockerfile` | 3000 | Nuxt production server (SPA build) |

## Volumes
- `db-data` — PostgreSQL data. Delete it to re-run schema + seed.
- `uploads` — attachment files at `/data/uploads` in the API container.

## Configuration
Copy `.env.example` to `.env` and set real values. Compose requires `POSTGRES_PASSWORD` and `JWT_SECRET`; it refuses to start without them.

Important values:
- `DB_PORT` — host port for PostgreSQL. Change to `5433` if 5432 is taken, and update `DATABASE_URL` to match for host-run development.
- `DATABASE_URL` — used when running the API on the host, not inside Compose (the API container builds its own URL pointing at `db`).
- `CORS_ORIGIN` — browser origin allowed to call the API (default `http://localhost:3000`).
- `NUXT_PUBLIC_API_BASE` — browser-visible API URL (default `http://localhost:3001/api/v1`).
- `JIRA_ENCRYPTION_KEY` — 32-byte key used to encrypt Jira tokens at rest. Generate with `openssl rand -hex 32`. Jira settings cannot be saved without it.

No credentials are committed. `.env` is ignored by Git.

## Commands
```bash
docker compose up --build      # start everything, foreground
docker compose up -d --build   # start detached
docker compose ps              # service + health status
docker compose logs -f api     # API logs
docker compose down            # stop, keep volumes
docker compose down -v         # stop and delete database + uploads (destructive)
```

## Startup order and health
- `db` has a `pg_isready` health check.
- `api` waits for `db` to be healthy and exposes `/api/v1/health`, which also checks the database.
- `web` waits for the API health check before starting.

## Safety
- The compose database is a local development database. Do not point these variables at a production server.
- `docker compose down -v` deletes local data. Never run it against an environment that matters.
