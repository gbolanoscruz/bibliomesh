-- =============================================================================
-- BiblioMesh V9 — Interlibrary Lending (ILL) Custody Workflow (Zero Student PII)
-- =============================================================================

CREATE TABLE IF NOT EXISTS interlibrary_loans (
    id BIGSERIAL PRIMARY KEY,
    request_code VARCHAR(64) NOT NULL UNIQUE,
    requesting_school_id BIGINT NOT NULL REFERENCES schools(id),
    lending_school_id BIGINT NOT NULL REFERENCES schools(id),
    title_id BIGINT NOT NULL REFERENCES bibliographic_titles(id),
    copy_id BIGINT REFERENCES book_copies(id),
    status VARCHAR(32) NOT NULL DEFAULT 'REQUESTED'
        CHECK (status IN (
            'REQUESTED',
            'APPROVED',
            'LOANED_INTERLIBRARY',
            'RECEIVED',
            'RETURNED_TO_ORIGIN',
            'COMPLETED',
            'REJECTED',
            'CANCELLED'
        )),
    requested_by_email VARCHAR(150) NOT NULL,
    approved_by_email VARCHAR(150),
    due_date DATE,
    request_notes TEXT,
    response_notes TEXT,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    approved_at TIMESTAMPTZ,
    dispatched_at TIMESTAMPTZ,
    received_at TIMESTAMPTZ,
    returned_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_ill_distinct_schools CHECK (requesting_school_id <> lending_school_id)
);

CREATE INDEX IF NOT EXISTS idx_ill_requesting_school ON interlibrary_loans (requesting_school_id, status);
CREATE INDEX IF NOT EXISTS idx_ill_lending_school ON interlibrary_loans (lending_school_id, status);
CREATE INDEX IF NOT EXISTS idx_ill_copy_id ON interlibrary_loans (copy_id) WHERE copy_id IS NOT NULL;