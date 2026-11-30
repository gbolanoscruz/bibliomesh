package com.bibliomesh.catalog.internal;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BookCopyRepository extends JpaRepository<BookCopy, Long> {

    List<BookCopy> findByTitleIdOrderByInscriptionNumberAsc(Long titleId);
    List<BookCopy> findByTitleIdInOrderByInscriptionNumberAsc(List<Long> titleIds);
    
    long countByTitleId(Long titleId);

    boolean existsByInscriptionNumberIgnoreCase(String inscriptionNumber);

    Optional<BookCopy> findByInscriptionNumberIgnoreCase(String inscriptionNumber);

    java.util.List<BookCopy> findByTitleIdOrderByIdAsc(Long titleId);
}