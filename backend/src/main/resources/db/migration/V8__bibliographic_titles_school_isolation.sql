-- =============================================================================
-- BiblioMesh V8 — Aislamiento multi-escuela en títulos bibliográficos
-- =============================================================================

ALTER TABLE bibliographic_titles
    ADD COLUMN IF NOT EXISTS school_id BIGINT REFERENCES schools(id);

-- 1. Asignar cada título a la primera escuela que tenga ejemplares asociados
UPDATE bibliographic_titles bt
SET school_id = (
    SELECT MIN(bc.school_id)
    FROM book_copies bc
    WHERE bc.title_id = bt.id
      AND bc.school_id IS NOT NULL
)
WHERE bt.school_id IS NULL;

-- 2. Si un mismo título tenía ejemplares de otra escuela, clonarlo para esa escuela
DO $$
DECLARE
    rec RECORD;
    new_title_id BIGINT;
BEGIN
    FOR rec IN
        SELECT DISTINCT bc.title_id, bc.school_id
        FROM book_copies bc
        JOIN bibliographic_titles bt ON bt.id = bc.title_id
        WHERE bc.school_id IS NOT NULL
          AND bt.school_id IS NOT NULL
          AND bc.school_id <> bt.school_id
    LOOP
        INSERT INTO bibliographic_titles (
            school_id, isbn, title, subtitle, preferred_title, author,
            publisher, publication_place, publication_year, series, volume,
            dewey_code, cutter_code, descriptors, synopsis, general_note,
            cover_url, marc_extras, collection_prefix, is_recreational,
            is_recommended, created_at, updated_at
        )
        SELECT
            rec.school_id, isbn, title, subtitle, preferred_title, author,
            publisher, publication_place, publication_year, series, volume,
            dewey_code, cutter_code, descriptors, synopsis, general_note,
            cover_url, marc_extras, collection_prefix, is_recreational,
            is_recommended, created_at, updated_at
        FROM bibliographic_titles
        WHERE id = rec.title_id
        RETURNING id INTO new_title_id;

        UPDATE book_copies
        SET title_id = new_title_id
        WHERE title_id = rec.title_id
          AND school_id = rec.school_id;
    END LOOP;
END $$;

CREATE INDEX IF NOT EXISTS idx_titles_school_id
    ON bibliographic_titles (school_id);

CREATE INDEX IF NOT EXISTS idx_titles_school_isbn
    ON bibliographic_titles (school_id, isbn)
    WHERE isbn IS NOT NULL;