# ADR-007: Read-Model Reporting Module and Zero-Dependency Analytics

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** BiblioMesh Core Maintainers

## Context

School librarians need operational analytics for monthly/annual MEP reporting and daily overdue follow-up: loan volume trends (by day, week, month, and year), Top 10 most requested books (combining home loans and in-room consultations), Top 10 active readers, and a list of overdue loans.

Three constraints shaped the design:
1. **Spring Modulith Boundaries & Performance:** Fetching JPA entities across `catalog`, `circulation`, and `patrons` via Java APIs would introduce N+1 queries and heavy memory usage on Cloud Run.
2. **Frontend Supply-Chain & Theming:** Adding third-party charting libraries (e.g., Chart.js, Recharts) increases bundle size, adds Dependabot/Trivy maintenance surface, and requires custom theme wiring across BiblioMesh's 4 UI themes.
3. **$0/Month Infrastructure:** Sending automated overdue emails or SMS messages would require configuring an external SMTP/SMS provider, managing credentials, and risking free-tier quotas.

## Decision

We implement analytics as a dedicated, read-only Spring Modulith module (`com.bibliomesh.reports`) paired with a zero-dependency frontend dashboard (`ReportsTab.tsx`):

1. **CQRS-Lite SQL Read-Model (`ReportsService`):**
   - Depends only on `com.bibliomesh.auth` (`AuthTokenVerifier` / `AuthPrincipal`) to enforce school-scoped access (`school_id` filtering).
   - Executes `@Transactional(readOnly = true)` PostgreSQL aggregate queries directly via `JdbcTemplate`, leveraging `generate_series`, `DATE_TRUNC` (normalized to `America/Costa_Rica` timezone), and CTEs to return gap-free time series, rankings, and overdue calculations.
   - Exposes a single consolidated endpoint (`GET /api/reports/overview?period=...&school=...`) to minimize HTTP round-trips on serverless Cloud Run + Neon.
2. **Zero-Dependency SVG Charts:**
   - Renders bar charts and proportional progress bars using pure SVG and Tailwind CSS classes, automatically inheriting the active theme (`dark`, `light`, `blue`, `pink`) with zero additional npm packages.
3. **Zero-Cost Overdue Outreach:**
   - Provides a one-click **Copy reminder** action (pre-formatted for WhatsApp or email) and UTF-8 BOM CSV export for Excel/MEP spreadsheets instead of an automated SMTP integration.

## Consequences

### Positive
- **High efficiency:** Complex aggregations run inside PostgreSQL in a single round-trip without loading entity graphs into JVM memory.
- **Clean module isolation:** `reports` does not couple to internal repositories or services of `catalog`, `circulation`, or `patrons`.
- **Zero extra dependencies or costs:** No new npm libraries, no charting CVE surface, and no paid email/SMS gateways.

### Negative / Trade-offs
- **Schema coupling:** Native SQL queries in `ReportsService` depend directly on table and column names (`loans`, `book_copies`, `bibliographic_titles`, `room_consultations`, `patrons`, `tech_resources`); future Flyway migrations that rename these columns must update `ReportsService` accordingly.
- **PostgreSQL-specific SQL:** Uses PostgreSQL-specific functions (`generate_series`, `DATE_TRUNC`, `AT TIME ZONE`), which is acceptable since PostgreSQL is our standard database.
- **Manual overdue dispatch:** Librarians manually paste copied reminders into WhatsApp/email rather than relying on automated background notifications.
- **Manual individual overdue dispatch:** Librarians manually paste copied per-patron reminders into WhatsApp/email; automated monthly executive summaries for administrators (including overdue snapshots) are handled separately via [ADR-008](008-automated-monthly-email-reports.md).