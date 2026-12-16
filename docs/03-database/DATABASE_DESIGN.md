# Database Design

## Platform
Existing PostgreSQL server.

## Design principles
- Define ownership for every table.
- Use foreign keys and appropriate indexes.
- Choose UUID or another key strategy consistently.
- Store timestamps consistently (prefer `timestamptz`).
- Define retention, backup, and migration policies.
- Never store uploaded file binaries in ordinary relational columns unless justified.

## ORM
Pending decision; see technology decisions.

## Environment
Use environment variables or secret management for connection details. Never commit credentials.
