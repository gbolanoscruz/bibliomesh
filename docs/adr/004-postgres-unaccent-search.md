# ADR-004: Accent-Insensitive Catalog Search via PostgreSQL `unaccent`

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** BiblioMesh Core Maintainers

## Context

BiblioMesh serves Spanish-speaking school libraries where titles, authors, and subjects frequently contain diacritics (e.g., *tía*, *Niño*, *Español*, *dinámicas*). Students and librarians often type queries without accents (e.g., searching `tia` expecting *Cuentos de mi tía Panchita*). Standard SQL `LOWER(...) LIKE ...` queries fail to match accented characters.

Introducing a dedicated search engine (Elasticsearch, OpenSearch, Meilisearch, or Algolia) would require additional hosting, synchronization pipelines, and potential monthly costs, violating our $0/month architecture constraint.

## Decision

We implement accent-insensitive search natively in PostgreSQL using the built-in **`unaccent`** extension:

1. **Schema Migration (`V6__enable_unaccent.sql`):** Enables `CREATE EXTENSION IF NOT EXISTS unaccent;` via Flyway.
2. **Repository Queries:** Native paginated queries in `BibliographicTitleRepository` and `AudiovisualResourceRepository` normalize both indexed text columns and user input using `LOWER(unaccent(...)) LIKE LOWER(unaccent(CONCAT('%', :query, '%')))`.
3. **Frontend Alignment:** The OPAC UI uses a 300ms debounced search with request-order guards (preventing race conditions) and a client-side NFD accent-stripping highlighter (`HighlightText`) so matched substrings are visually emphasized regardless of diacritics.

## Consequences

### Positive
- **$0 additional infrastructure:** Runs directly on Neon Serverless PostgreSQL with no external sync jobs or services.
- **Immediate consistency:** Newly cataloged or edited books are searchable immediately.
- **Better UX for Spanish speakers:** Matches both accented and unaccented queries seamlessly across books and audiovisual resources.

### Negative / Trade-offs
- **Query performance at scale:** Leading-wildcard `LIKE '%...%'` with `unaccent()` cannot use standard B-tree indexes. For current school catalog sizes (thousands to tens of thousands of titles), latency is acceptable; if the catalog grows significantly, we can add a generated normalized column with a `pg_trgm` GIN index without changing the API contract.