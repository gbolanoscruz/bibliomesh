# ADR-005: Public Support Reporting via Backend GitHub Issues Proxy

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** BiblioMesh Core Maintainers

## Context

Librarians, teachers, and students need a frictionless way to report bugs, ask questions, or suggest improvements directly from BiblioMesh. Most end users in public schools do not have GitHub accounts, making a GitHub-only issue tracker a barrier to adoption. However, exposing a GitHub token in the frontend is unacceptable from a security standpoint.

## Decision

We introduce an isolated Spring Modulith module (`com.bibliomesh.support`) that acts as a controlled backend proxy to the GitHub Issues API:

1. **Backend Endpoint (`POST /api/public/support/issues`):** Accepts category (`BUG`, `QUESTION`, `ENHANCEMENT`), title, description, optional contact info, and automatic UI context (school code, active tab, role), then creates a labeled issue in `gbolanoscruz/bibliomesh` via `RestClient`.
2. **Least-Privilege Credentials:** Uses a GitHub Fine-Grained Personal Access Token (`APP_GITHUB_TOKEN`) scoped strictly to `Issues: Read and write` on this single repository, injected at runtime via GitHub Actions Secrets into Cloud Run.
3. **Abuse Mitigation:**
   - **Honeypot field (`website`):** Silently drops automated bot submissions without calling GitHub.
   - **In-memory IP rate limiting:** Limits submissions to 5 requests per 15-minute window per client IP.
   - **Input validation & safe redirects:** Enforces payload length constraints on the backend and validates returned GitHub URLs on the frontend.
4. **Direct Fallback:** The support modal also provides a pre-filled direct GitHub Issues link for users who do have a GitHub account or if the server token is not configured.

## Consequences

### Positive
- **Zero friction for school staff:** Anyone can submit structured bug reports with automatic context in seconds without creating a GitHub account.
- **Secure credential handling:** The GitHub token never leaves the backend environment and has minimal blast radius.
- **Clean modular boundary:** Lives in its own Spring Modulith module (`support`) with zero internal dependencies on catalog or circulation.

### Negative / Trade-offs
- **Ephemeral rate limit state:** In-memory rate limiting resets on Cloud Run cold starts or across multiple instances; acceptable for current scale (`max-instances=2`), and can be moved to PostgreSQL or Cloudflare WAF rules if spam increases.
- **Token rotation:** Fine-grained GitHub PATs have an expiration date and must be rotated periodically in GitHub Secrets.