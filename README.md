# 📚 BiblioMesh

[![Security & Vulnerability Scan](https://github.com/gbolanoscruz/bibliomesh/actions/workflows/security-scan.yml/badge.svg)](https://github.com/gbolanoscruz/bibliomesh/actions/workflows/security-scan.yml)
[![License: GPL v3](https://img.shields.io/badge/License-GPLv3-blue.svg)](LICENSE)

Open-source, **multi-school library management system (with planned peer-to-peer federation)** featuring multi-source ISBN lookup, Dewey/Cutter cataloging, physical copy condition tracking, circulation & in-room consultation tracking, an accent-insensitive public OPAC, admin analytics with automated monthly Excel/email digests, and planned peer-to-peer **interlibrary loans (ILL)**. Built as a **Modular Monolith** with **Spring Boot (Spring Modulith)**, **Next.js**, and **Neon Serverless PostgreSQL** on a **$0/month cloud architecture**.

---

## 🏛️ Architecture

Each school can manage its own library catalog and circulation while keeping student data private. Partner libraries can optionally federate over a signed REST contract to search availability and coordinate interlibrary loans.

```mermaid
flowchart LR
    Staff([Librarian / Scanner]) -->|HTTPS| UI[Next.js Web<br/>Themes · OPAC · Admin]
    Student([Students / Public]) -->|HTTPS| UI
    Cron([GitHub Actions Cron<br/>1st of Month]) -->|X-Cron-Secret| API
    UI -->|REST API| API[BiblioMesh Backend<br/>Spring Boot + Spring Modulith]
    API -->|ISBN Lookup| Ext[Google Books · Open Library<br/>+ Crossref Fallback]
    API -->|Support Issues| GH[GitHub Issues API]
    API -->|Monthly Digest + XLSX| SMTP[Gmail SMTP]
    API -->|JDBC / Flyway| DB[(Neon PostgreSQL<br/>with unaccent)]
    API <-->|Federated ILL API<br/>No Student PII| Peer[Partner School<br/>BiblioMesh Node]
```

### Core Modules (`backend/`)

| Module | Responsibility | Status |
| :--- | :--- | :---: |
| **`auth`** | JWT authentication, role-based access (`SUPER_ADMIN` / school admins), and school-scoped permissions | ✅ Implemented |
| **`catalog`** | Bibliographic titles (multi-source ISBN-10/13 auto-fill, cover preview, inline editing), physical copies (Dewey, Cutter, inscription #, physical condition & availability), audiovisual & didactic resource CRUD, tech equipment, and spine/barcode label queues | ✅ Implemented |
| **`patrons`** | Students, teachers, and staff profiles (grade/section, active status, borrowing limits) | ✅ Implemented |
| **`circulation`** | External loans, barcode-driven returns, in-room consultations with recent history & undo, and dashboard stats | ✅ Implemented |
| **`reports`** | Read-only admin analytics via SQL aggregations (loan charts, Top 10 books & patrons, overdue CSV/clipboard alerts) plus automated monthly HTML email digests with 6-month trend charts and 7-sheet `.xlsx` raw-data attachments | ✅ Implemented |
| **`support`** | Public support & bug reporting modal connected to GitHub Issues API (honeypot + IP rate limiting + direct GitHub fallback) | ✅ Implemented |
| **`opac`** | Public, read-only catalog search and school-filtered availability | ✅ Implemented |
| **`interlibrary`** | Cross-school availability search (zero student PII) and library-to-library loan custody workflow (`REQUESTED` → `COMPLETED`) | ✅ Implemented |

---

## ✨ Key Features

- **Public OPAC & Smart Search:** Read-only public catalog by school with accent-insensitive PostgreSQL `unaccent` search, debounced live filtering, highlighted search matches, and MEP filters (*Lectura Recreativa*, *Lectura Recomendada*, *Solo disponibles*).
- **Multi-Source ISBN Auto-Cataloging:** Automatic ISBN-10 ↔ ISBN-13 conversion cascading through Local Catalog → Google Books → Open Library (Books & Search APIs) → Crossref, with live cover URL preview.
- **Granular Catalog & Copy Management:** Edit bibliographic metadata (`EditTitleModal`), create/edit audiovisual and didactic materials (`EditAudiovisualModal`), and track individual copy status (`AVAILABLE`, `LOANED`, `DAMAGED`, `LOST`, `WITHDRAWN`), physical condition (`EXCELLENT`, `GOOD`, `FAIR`, `POOR`), and inventory verification (`EditCopyModal`).
- **Circulation & In-Room Consultations:** Scanner-friendly checkout/return workflow plus fast in-room consultation logging with recent history and one-click undo.
- **Admin Analytics & Overdue Management:** Dedicated `Reports` tab featuring zero-dependency SVG loan charts (day, week, month, year), Top 10 most requested books (loans + in-room consultations), Top 10 active readers, and overdue loan alerts with one-click copyable reminder messages and CSV export.
- **Automated Monthly Email Digests:** Scheduled via GitHub Actions Cron on the 1st of every month (with manual `workflow_dispatch` support), sending each school's administrators an HTML report with 6-month trend charts, catalog condition breakdown, overdue summary, Top 10 rankings, and a 5-sheet Excel (`.xlsx`) raw-data attachment.
- **Customizable UI Themes:** Persistent cookie-based theme selector (`Dark`, `Light`, `Blue`, `Pink`) for both readers and staff.
- **Frictionless Support Reporting:** Built-in support modal that opens labeled GitHub Issues without requiring users to have a GitHub account.
- **Interlibrary Lending (ILL):** Accent-insensitive partner availability search and full institutional custody workflow (`REQUESTED` → `APPROVED` → `LOANED_INTERLIBRARY` → `RECEIVED` → `RETURNED_TO_ORIGIN` → `COMPLETED`) with automatic copy status sync and zero student PII exposure.

---

## 🛠️ Tech Stack

- **Backend:** Java 25, Spring Boot, Spring Modulith, Spring Data JPA, Spring Mail, FastExcel, Flyway (`V1`–`V7`), Custom HMAC-SHA256 JWT
- **Frontend:** Next.js (React + TypeScript), Tailwind CSS
- **Database:** Neon Serverless PostgreSQL (`unaccent` extension enabled)
- **Hosting ($0/mo):** Google Cloud Run (Backend) + Cloudflare Workers / Vercel (Frontend)
- **CI/CD & DevSecOps:** GitHub Actions (CI, Cloud Run deploy, Monthly Report Cron), Trivy, CodeQL & Dependabot (GitHub Default Setup), GitHub Rulesets

---

## ⚙️ Environment Variables & Secrets

| Variable / Secret | Scope | Description |
| :--- | :---: | :--- |
| `DB_URL` / `DB_USER` / `DB_PASSWORD` | Cloud Run | Neon PostgreSQL JDBC connection credentials |
| `JWT_SECRET` | Cloud Run | Secret key (32+ chars) used to sign admin JWT sessions |
| `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` | Cloud Run | Initial `SUPER_ADMIN` bootstrap credentials |
| `APP_GITHUB_TOKEN` | Cloud Run | Fine-grained GitHub PAT (`Issues: Read and write` on this repo) for the support modal |
| `APP_GITHUB_REPO` | Cloud Run | Target repository for support issues (default: `gbolanoscruz/bibliomesh`) |
| `MAIL_USERNAME` / `MAIL_PASSWORD` | Cloud Run | Dedicated Gmail address and 16-char App Password for SMTP delivery |
| `REPORTS_CRON_SECRET` | Cloud Run + Actions | Shared secret sent via `X-Cron-Secret` to authorize monthly digest dispatch |
| `BACKEND_URL` | GitHub Actions | Public Cloud Run base URL used by `monthly-report.yml` |
| `BIBLIOMESH_CORS_ALLOWED_ORIGINS` | Cloud Run | Comma-separated frontend origins allowed by CORS (default: `http://localhost:3000`) |
| `NEXT_PUBLIC_API_URL` | Frontend build | Public backend URL used by the Next.js client (default: `http://localhost:8080`) |

---

## 📂 Repository Structure

```text
bibliomesh/
├── .github/
│   ├── pull_request_template.md
│   └── workflows/               # CI/CD, Cloud Run deploy, monthly report cron, and Trivy scans
├── backend/                     # Spring Boot + Spring Modulith API
├── frontend/                    # Next.js admin panel + public OPAC
├── docs/
│   └── adr/                     # Architecture Decision Records
├── CONTRIBUTING.md
├── LICENSE                      # GNU GPL v3.0
└── SECURITY.md
```

---

## 🗺️ Roadmap

- [x] Repository bootstrap, GPLv3 license, and DevSecOps guardrails (Rulesets and Trivy)
- [x] Architecture Decision Records (`ADR-001`–`ADR-008`)
- [x] PostgreSQL schema design (Flyway `V1`–`V7`, including `unaccent`) & Spring Modulith modules
- [x] Multi-source ISBN auto-cataloging (Google Books + Open Library + Crossref) & cover preview
- [x] Next.js Admin Panel + Public OPAC + Theme selector + Copy condition tracking + Audiovisual CRUD + GitHub Issues support modal
- [x] Admin analytics (`reports`) with loan charts, Top 10 rankings, overdue CSV/clipboard alerts, and automated monthly email + Excel digests
- [x] Architecture Decision Records (`ADR-001`–`ADR-009`)
- [x] PostgreSQL schema design (Flyway `V1`–`V9`, including `unaccent` and school-isolated catalogs) & Spring Modulith modules
- [x] Intra-instance interlibrary loan custody module (`interlibrary`)
- [ ] Cross-instance peer-to-peer federation (`/api/federation/*` — ADR-002 Phase 2)

---

## Documentation

- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)
- [ADR-001: Modular Monolith Architecture with Spring Boot & Spring Modulith](docs/adr/001-modular-monolith-spring-modulith.md)
- [ADR-002: Federated Peer-to-Peer Interlibrary Lending (ILL)](docs/adr/002-federated-interlibrary-architecture.md)
- [ADR-003: Logical Multi-Tenancy and School-Scoped JWT RBAC](docs/adr/003-logical-multitenancy-and-jwt-rbac.md)
- [ADR-004: Accent-Insensitive Catalog Search via PostgreSQL `unaccent`](docs/adr/004-postgres-unaccent-search.md)
- [ADR-005: Public Support Reporting via Backend GitHub Issues Proxy](docs/adr/005-public-support-github-issues-proxy.md)
- [ADR-006: Multi-Source ISBN Lookup Cascade with ISBN-10/13 Normalization](docs/adr/006-multi-source-isbn-cascade.md)
- [ADR-007: Read-Model Reporting Module and Zero-Dependency Analytics](docs/adr/007-reporting-read-model-and-zero-dep-analytics.md)
- [ADR-008: Automated Monthly Email Reports via GitHub Actions Cron, Gmail SMTP, and FastExcel](docs/adr/008-automated-monthly-email-reports.md)
- [ADR-009: Intra-Instance Interlibrary Loan (ILL) Custody Workflow](docs/adr/009-interlibrary-loan-custody-workflow.md)