# Instructions for AI Coding Agents

Before making changes:
- Read `README.md` and all relevant documents under `docs/`.
- Inspect the repository and identify existing conventions, dependencies, modules, and tests.
- Treat documented decisions as the baseline; flag contradictions rather than silently choosing.
- Preserve existing working behavior and avoid unnecessary rewrites.
- Do not invent business rules, credentials, production URLs, or infrastructure details.
- Ask a concise question when a missing decision blocks safe implementation.

While implementing:
- Make small, reviewable changes within the existing architecture.
- Keep frontend, backend, database, and API contracts consistent.
- Enforce authorization on the server, not only in the UI.
- Validate inputs and handle errors explicitly.
- Add or update tests for every behavior change.
- Never commit secrets. Use environment variables and provide `.env.example` placeholders.
- Do not run destructive migrations or modify production data without explicit approval.

After implementing:
- Run relevant formatting, linting, type checks, tests, and builds.
- Report changed files, decisions, commands run, results, and remaining risks.
- Update the relevant Markdown documents and note any unresolved decisions.
