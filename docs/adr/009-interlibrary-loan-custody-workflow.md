# ADR-009: Intra-Instance Interlibrary Loan (ILL) Custody Workflow

- **Status:** Accepted
- **Date:** 2026-12-01

## Context

Under [ADR-003](003-logical-multitenancy-and-jwt-rbac.md), BiblioMesh hosts multiple schools in a single $0/month deployment with strict school-level data isolation (`V4`, `V5`, `V8`). Partner schools in the same deployment need to locate available books in neighboring libraries and coordinate institutional loans immediately, without exposing student PII and without waiting for multi-instance peer federation ([ADR-002](002-federated-interlibrary-architecture.md)).

## Decision

We implement the `com.bibliomesh.interlibrary` module (Phase 1 of ILL) following the custody state machine defined in ADR-002:

1. **Dedicated Custody Table (`V9__interlibrary_loans.sql`):**
   - Stores institutional loan requests (`interlibrary_loans`) linking `requesting_school_id`, `lending_school_id`, `title_id`, and the assigned `copy_id`, enforcing `requesting_school_id <> lending_school_id`.
   - Zero student/patron PII is stored or queried in this module; student lending remains strictly local to the borrowing school.
2. **State Machine & Automatic Copy Status Sync:**
   - Lifecycle: `REQUESTED → APPROVED → LOANED_INTERLIBRARY → RECEIVED → RETURNED_TO_ORIGIN → COMPLETED` (plus pre-dispatch `REJECTED` and `CANCELLED` exits).
   - Role/school guards enforce that only the lending school can `approve`, `dispatch`, `reject`, or `complete`, while only the requesting school can `receive`, `return`, or `cancel`.
   - Dispatching atomically transitions `book_copies.status` from `AVAILABLE` to `LOANED_INTERLIBRARY`; completing restores it to `AVAILABLE`.
3. **Low Module Coupling (`allowedDependencies = {"auth"}`):**
   - Following the `reports` module pattern ([ADR-007](007-reporting-read-model-and-zero-dep-analytics.md)), `interlibrary` queries cross-school availability and updates copy status via parameterized SQL (`JdbcTemplate`), avoiding internal dependencies on `catalog.internal`.
4. **Admin UI (`InterlibraryTab.tsx`):**
   - Provides accent-insensitive partner availability search and an incoming/outgoing custody inbox in the Next.js admin panel.

## Consequences

### Positive
- Schools on the shared BiblioMesh deployment can exchange books immediately with full auditability and zero student PII leakage.
- Reuses the exact state machine planned in ADR-002, making Phase 2 (cross-instance `/api/federation/*` REST federation) an additive adapter rather than a rewrite.

### Negative / Trade-offs
- Cross-instance federation between separate BiblioMesh deployments remains deferred to Phase 2 (ADR-002).