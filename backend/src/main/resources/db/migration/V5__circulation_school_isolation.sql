-- =============================================================================
-- BiblioMesh V5 — Aislamiento multi-escuela en préstamos y consultas en sala
-- =============================================================================

ALTER TABLE loans
    ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id);

ALTER TABLE room_consultations
    ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id);

-- Backfill de registros existentes a partir del ejemplar o lector
UPDATE loans l
SET school_id = COALESCE(
    (SELECT bc.school_id FROM book_copies bc WHERE bc.id = l.copy_id),
    (SELECT p.school_id FROM patrons p WHERE p.id = l.patron_id)
)
WHERE l.school_id IS NULL;

UPDATE room_consultations rc
SET school_id = (SELECT bc.school_id FROM book_copies bc WHERE bc.id = rc.copy_id)
WHERE rc.school_id IS NULL;

CREATE INDEX IF NOT EXISTS idx_loans_school_id ON loans (school_id);
CREATE INDEX IF NOT EXISTS idx_room_consultations_school_id ON room_consultations (school_id);