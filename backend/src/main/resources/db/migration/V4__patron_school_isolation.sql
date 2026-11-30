-- =============================================================================
-- BiblioMesh V4 — Aislamiento multi-escuela para lectores (Zero-PII)
-- =============================================================================

ALTER TABLE patrons
    ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id);

-- Permite que dos escuelas distintas usen el mismo código genérico (ej. "123")
ALTER TABLE patrons DROP CONSTRAINT IF EXISTS patrons_identification_number_key;

CREATE UNIQUE INDEX IF NOT EXISTS ux_patrons_school_ident
    ON patrons (school_id, LOWER(identification_number))
    WHERE school_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS ux_patrons_global_ident
    ON patrons (LOWER(identification_number))
    WHERE school_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_patrons_school_id ON patrons (school_id);