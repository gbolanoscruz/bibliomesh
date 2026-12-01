# ADR-008: Automated Monthly Email Reports via GitHub Actions Cron, Gmail SMTP, and FastExcel

- **Status:** Accepted
- **Date:** 2026-12-01
- **Deciders:** BiblioMesh Core Maintainers

## Context

Following [ADR-007](007-reporting-read-model-and-zero-dep-analytics.md), librarians can view real-time analytics in the `Reports` tab. However, school administrators also need an automated monthly executive digest delivered on the 1st of every month containing:
- Total loans, new acquisitions (books and audiovisual/didactic materials), and catalog changes (damaged/lost copies)
- 6-month trend charts (home loans vs. in-room consultations) and physical condition breakdown
- Overdue loans, Top 10 most requested books, and Top 10 active readers
- An Excel (`.xlsx`) attachment with raw data for MEP reporting and local archiving

We needed to deliver this capability while preserving BiblioMesh's **$0/month cloud architecture** and Cloud Run's **512 MiB / scale-to-zero (`min-instances=0`)** constraints.

## Decision

We extend the read-only `com.bibliomesh.reports` module with a monthly digest pipeline (`MonthlyReportService` and `MonthlyReportExcelBuilder`) orchestrated externally:

1. **External Trigger via GitHub Actions Cron (`.github/workflows/monthly-report.yml`):**
   - Because Cloud Run scales to zero when idle, Spring's in-process `@Scheduled` tasks are unreliable without paying for minimum instances.
   - A GitHub Actions workflow runs on schedule (`0 13 1 * *`, 7:00 AM `America/Costa_Rica` on the 1st of each month) and supports manual `workflow_dispatch` with an optional `month` (`YYYY-MM`) parameter.
   - The workflow declares `permissions: {}` to enforce least-privilege `GITHUB_TOKEN` security (CodeQL compliant).
2. **Constant-Time Secret Authentication (`X-Cron-Secret`):**
   - The endpoint `POST /api/reports/monthly-digest/dispatch` validates the `X-Cron-Secret` header against `REPORTS_CRON_SECRET` using `MessageDigest.isEqual` (constant-time comparison), avoiding storing admin JWTs or passwords in the cron workflow.
3. **Gmail SMTP + Decoupled Actuator Health Check:**
   - Uses `spring-boot-starter-mail` with a dedicated Gmail account and App Password (`MAIL_USERNAME` / `MAIL_PASSWORD`) over STARTTLS (port `587`).
   - Explicitly sets `management.health.mail.enabled=false` so Cloud Run's `/actuator/health` readiness probes never fail with `503` due to external SMTP latency, rate limits, or missing local mail credentials.
4. **Email-Safe HTML/CSS Charts:**
   - Renders 6-month trend charts and physical condition distributions using pure HTML tables and inline CSS bars instead of `<svg>` (blocked by Gmail/Outlook) or server-side `Graphics2D` PNGs (which depend on OS fonts in slim Docker images).
5. **Lightweight Multi-Sheet `.xlsx` via `fastexcel`:**
   - Uses `org.dhatim:fastexcel` instead of Apache POI to build a 5-sheet workbook (`Tendencia 6 Meses`, `Prestamos del Mes`, `Morosidad`, `Top 10`, `Estado Catalogo`) in memory with minimal heap overhead and a smaller CVE surface for Trivy scans.
6. **Schema Support (`V7__add_audiovisual_created_at.sql`):**
   - Adds `created_at` to `audiovisual_resources` so monthly acquisition metrics accurately include new audiovisual and didactic items.

## Consequences

### Positive
- **$0/month operation:** Zero recurring cost for scheduling (GitHub Actions) or email delivery (Gmail SMTP free tier).
- **Resilient deployments:** Disabling `MailHealthIndicator` prevents SMTP issues from blocking Cloud Run rollouts or taking down the API.
- **Universal email rendering & small footprint:** HTML bar charts render consistently across desktop and mobile mail clients, and `fastexcel` fits comfortably within Cloud Run's 512 MiB memory limit.
- **On-demand replays:** Admins can re-run any historical month via GitHub Actions `workflow_dispatch`.

### Negative / Trade-offs
- **Gmail daily sending limits:** Gmail SMTP is capped (~500 recipients/day), which is sufficient for school admin digests but not suitable for mass student notifications.
- **GitHub Actions cron jitter:** Scheduled GitHub Actions workflows can experience slight delays during peak UTC hours; acceptable for a monthly summary.
- **Cold-start latency:** The first cron request on a scaled-to-zero Cloud Run instance incurs a brief startup delay before generating and sending the reports.