package com.bibliomesh.catalog.internal;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AudiovisualResourceRepository extends JpaRepository<AudiovisualResource, Long> {

    @Query(
        value = """
            SELECT ar.* FROM audiovisual_resources ar
            WHERE (
                :query IS NULL OR :query = '' OR
                LOWER(unaccent(ar.item_type)) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(unaccent(COALESCE(ar.description, ''))) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(unaccent(COALESCE(ar.author, ''))) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(unaccent(COALESCE(ar.publisher, ''))) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(ar.inscription_number) LIKE LOWER(CONCAT('%', :query, '%'))
            )
            AND (
                :schoolCode IS NULL OR :schoolCode = '' OR
                EXISTS (
                    SELECT 1 FROM schools s
                    WHERE s.id = ar.school_id
                      AND UPPER(s.code) = UPPER(:schoolCode)
                )
            )
            ORDER BY ar.item_type ASC, ar.inscription_number ASC
            """,
        countQuery = """
            SELECT COUNT(*) FROM audiovisual_resources ar
            WHERE (
                :query IS NULL OR :query = '' OR
                LOWER(unaccent(ar.item_type)) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(unaccent(COALESCE(ar.description, ''))) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(unaccent(COALESCE(ar.author, ''))) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(unaccent(COALESCE(ar.publisher, ''))) LIKE LOWER(unaccent(CONCAT('%', :query, '%'))) OR
                LOWER(ar.inscription_number) LIKE LOWER(CONCAT('%', :query, '%'))
            )
            AND (
                :schoolCode IS NULL OR :schoolCode = '' OR
                EXISTS (
                    SELECT 1 FROM schools s
                    WHERE s.id = ar.school_id
                      AND UPPER(s.code) = UPPER(:schoolCode)
                )
            )
            """,
        nativeQuery = true
    )
    Page<AudiovisualResource> searchPaged(
            @Param("query") String query,
            @Param("schoolCode") String schoolCode,
            Pageable pageable);

    boolean existsByInscriptionNumberIgnoreCase(String inscriptionNumber);

    boolean existsByInscriptionNumberIgnoreCaseAndIdNot(String inscriptionNumber, Long id);
}