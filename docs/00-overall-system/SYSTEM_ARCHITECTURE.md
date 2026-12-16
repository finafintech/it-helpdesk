# System Architecture

## 1. Architecture principles
- Independently deployable backend services with clear ownership.
- REST APIs with documented OpenAPI contracts.
- Services should be stateless where practical.
- Avoid premature infrastructure complexity.
- Keep a migration path to Kubernetes.

## 2. Logical components
- Nuxt web application
- API entry point / reverse proxy
- Authentication and user service
- Issue service
- Vendor service
- Attachment service
- Notification service (later phase)
- Reporting service (later phase)
- Existing PostgreSQL infrastructure
- Private file/object storage

## 3. Service boundaries
Define responsibilities, owned data, and dependencies for each service in `docs/02-backend/`.

## 4. Communication
- Synchronous: REST/HTTPS.
- Asynchronous messaging: decide when workflows require it; do not introduce a broker without a concrete use case.

## 5. Deployment topology
Docker Compose for local development and initial implementation. Keep container images and configuration portable for future Kubernetes deployment.

## 6. Resilience
Define health checks, timeouts, retries, idempotency, and graceful failure behavior.

## 7. Architecture diagrams
Add context, container, and deployment diagrams here.
