# ADR-006: Multi-Source ISBN Lookup Cascade with ISBN-10/13 Normalization

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** BiblioMesh Core Maintainers

## Context

School libraries in Costa Rica and Latin America hold a mix of older books (indexed with ISBN-10), modern editions (ISBN-13), local Spanish-language publishers, and academic/educational textbooks. Relying on a single external metadata provider (such as Google Books alone) leaves a high percentage of school books unfound, forcing librarians to enter bibliographic fields manually.

Commercial ISBN databases (e.g., ISBNdb, OCLC WorldCat paid APIs) require recurring subscriptions that violate BiblioMesh's $0/month architecture constraint.

## Decision

We implement a **zero-API-key, cascading multi-source lookup strategy** inside `IsbnLookupService` (`com.bibliomesh.catalog`):

1. **ISBN-10 ↔ ISBN-13 Candidate Generation:** Before querying any source, the service strips non-ISBN characters and computes the equivalent alternate format (`978`-prefixed ISBN-13 ↔ ISBN-10). Both candidates are checked against every tier.
2. **Lookup Cascade Order:**
   1. **Local Catalog (`bibliographic_titles`):** Checks existing shared titles first to prevent duplicate entries and immediately report existing copy counts.
   2. **Google Books API (`/volumes?q=isbn:{isbn}`):** Primary external source for title, authors, publisher, publication year, synopsis, categories, and HTTPS cover thumbnails. If a match lacks a cover image, it falls back to Open Library to enrich the cover URL.
   3. **Open Library Books API (`/api/books?bibkeys=ISBN:...`):** Secondary structured metadata and cover source.
   4. **Open Library Search API (`/search.json?isbn=...`):** Catches Spanish and regional editions omitted by `/api/books`, constructing cover URLs via `cover_i` when available.
   5. **Crossref API (`api.crossref.org/works?filter=isbn:...`):** Final fallback covering university presses, textbooks, and educational publications.
3. **Fault Isolation:** Each external provider call is wrapped in exception handling so timeouts or upstream errors gracefully fall through to the next source without failing the request.
4. **Frontend Cover Validation:** Cover URLs populated from external sources or manually pasted by librarians are validated on the client (`http:` / `https:` protocol check via `URL`) before rendering live previews.

## Consequences

### Positive
- **$0/month operating cost:** All external providers are free and require no API keys or secret management.
- **Higher hit rate for Latin American & older books:** Combining ISBN-10/13 conversion with four external endpoints significantly reduces manual data entry.
- **Resilience:** An outage or rate limit in one provider automatically falls back to the remaining sources.

### Negative / Trade-offs
- **Worst-case latency:** When an ISBN does not exist in any provider, sequential cascade calls across both ISBN-10 and ISBN-13 candidates can take several seconds before returning `NONE`.
- **Unauthenticated rate limits:** Free public endpoints (especially Google Books and Open Library) may throttle bursts of requests; because lookups are triggered manually one book at a time during cataloging, this is acceptable for school library workloads.