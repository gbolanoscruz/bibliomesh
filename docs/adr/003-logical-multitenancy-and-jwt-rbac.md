# ADR-003: Logical Multi-Tenancy and School-Scoped JWT RBAC

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** BiblioMesh Core Maintainers

## Context

The initial architecture envisioned deploying one isolated backend instance and one PostgreSQL database per participating school. While strong for physical isolation, managing separate Cloud Run services, Neon databases, CI/CD secrets, and Flyway migrations per school introduces high operational overhead and risks exceeding free-tier ($0/month) cloud quotas as more public schools onboard.

At the same time, each school must strictly manage its own physical inventory, patrons, loans, and in-room consultations without interfering with other schools, while sharing a common bibliographic catalog (`bibliographic_titles`) to reduce duplicate cataloging work.

## Decision

We adopt **logical multi-tenancy** inside a single shared PostgreSQL database and Spring Boot backend, enforced via **school-scoped JWT Role-Based Access Control (RBAC)**:

1. **Shared vs. Scoped Data:**
   - `bibliographic_titles` acts as a shared bibliographic catalog across schools.
   - Operational tables (`book_copies`, `audiovisual_resources`, `patrons`, `loans`, `room_consultations`, and per-school inscription sequences in `schools`) are scoped by `school_id`.
2. **Authentication & Authorization:**
   - Stateless JWT authentication (`com.bibliomesh.auth`) issues tokens containing the user's role (`SUPER_ADMIN` or school-level admin/librarian) and assigned `schoolId`.
   - Service-layer guards (`AuthPrincipal.canManageSchool(...)`) enforce that school admins can only create, update, or circulate resources belonging to their assigned school, while `SUPER_ADMIN` retains cross-school administrative access.
   - Bibliographic titles (`bibliographic_titles`) are scoped by `school_id` (`V8`), allowing each school's librarians to edit their own titles, covers, and MEP reading flags without affecting other schools.
   - Every bearer token is checked against the active database account and the account's current role and school assignment.
   - Public OPAC endpoints remain unauthenticated and read-only, optionally filtered by `school` code.

## Consequences

### Positive
- **Zero-cost scalability:** Multiple schools run on a single Cloud Run service and Neon PostgreSQL database ($0/month).
- **Fast onboarding:** Adding a new school requires only a row in `schools` and a school admin account, with no new infrastructure or CI/CD pipelines.
- **Reduced duplicate cataloging:** ISBN metadata and bibliographic titles can be reused across schools while keeping physical copies and student records isolated.

### Negative / Trade-offs
- **Application-enforced isolation:** Data isolation relies on consistent `school_id` filtering and `canManageSchool(...)` checks in the service layer rather than physical database boundaries.
- **Migration path:** If a school ever requires strict physical isolation, its records can be exported by `school_id` into a dedicated instance (preserving compatibility with ADR-002's federated model).