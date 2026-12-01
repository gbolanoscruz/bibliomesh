package com.bibliomesh.catalog.internal;

import com.bibliomesh.catalog.CatalogDtos;
import com.bibliomesh.catalog.CatalogDtos.AddCopyRequest;
import com.bibliomesh.catalog.CatalogDtos.BookCopyResponse;
import com.bibliomesh.catalog.CatalogDtos.CreateTitleRequest;
import com.bibliomesh.catalog.CatalogDtos.LibrarySettingsResponse;
import com.bibliomesh.catalog.CatalogDtos.TitleResponse;
import com.bibliomesh.catalog.CatalogDtos.UpdateCopyStatusRequest;
import com.bibliomesh.catalog.CatalogDtos.UpdateSettingsRequest;
import com.bibliomesh.catalog.CopyStatus;
import java.time.OffsetDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class CatalogService {

    private final BibliographicTitleRepository titleRepository;
    private final BookCopyRepository copyRepository;
    private final LibrarySettingsRepository settingsRepository;
    private final IsbnLookupService isbnLookupService;
    private final AudiovisualResourceRepository audiovisualRepository;
    private final org.springframework.jdbc.core.JdbcTemplate jdbcTemplate;

    public CatalogService(
            BibliographicTitleRepository titleRepository,
            BookCopyRepository copyRepository,
            AudiovisualResourceRepository audiovisualRepository,
            LibrarySettingsRepository settingsRepository,
            IsbnLookupService isbnLookupService,
            org.springframework.jdbc.core.JdbcTemplate jdbcTemplate) {
        this.titleRepository = titleRepository;
        this.copyRepository = copyRepository;
        this.settingsRepository = settingsRepository;
        this.isbnLookupService = isbnLookupService;
        this.audiovisualRepository = audiovisualRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

   @Transactional
    public TitleResponse createTitleWithFirstCopy(CreateTitleRequest req) {
        return createTitleWithFirstCopy(req, null);
    }

    @Transactional
    public TitleResponse createTitleWithFirstCopy(
            CreateTitleRequest req,
            com.bibliomesh.auth.AuthPrincipal principal) {
        Long targetSchoolId = resolveTargetSchoolId(principal);

        BibliographicTitle title = new BibliographicTitle();
        title.setSchoolId(targetSchoolId);
        String normalizedIsbn = isbnLookupService.normalizeIsbn(req.isbn());
        title.setIsbn(normalizedIsbn.isEmpty() ? null : normalizedIsbn);
        title.setTitle(req.title().trim());
        title.setSubtitle(trimOrNull(req.subtitle()));
        title.setPreferredTitle(trimOrNull(req.preferredTitle()));
        title.setAuthor(trimOrNull(req.author()));
        title.setPublisher(trimOrNull(req.publisher()));
        title.setPublicationPlace(trimOrNull(req.publicationPlace()));
        title.setPublicationYear(trimOrNull(req.publicationYear()));
        title.setSeries(trimOrNull(req.series()));
        title.setVolume(trimOrNull(req.volume()));
        title.setDeweyCode(trimOrNull(req.deweyCode()));
        title.setCutterCode(trimOrNull(req.cutterCode()));
        title.setDescriptors(req.descriptors());
        title.setSynopsis(trimOrNull(req.synopsis()));
        title.setGeneralNote(trimOrNull(req.generalNote()));
        title.setCoverUrl(trimOrNull(req.coverUrl()));
        title.setMarcExtras(req.marcExtras());
                
        BibliographicTitle savedTitle = titleRepository.save(title);
        BookCopy firstCopy = createCopyEntity(
                savedTitle, req.inscriptionNumber(), req.shelfLocation(), targetSchoolId);
        return toTitleResponse(savedTitle, List.of(firstCopy));
    }

    @Transactional
    public BookCopyResponse addCopy(Long titleId, AddCopyRequest req) {
        return addCopy(titleId, req, null);
    }

    @Transactional
    public BookCopyResponse addCopy(
            Long titleId,
            AddCopyRequest req,
            com.bibliomesh.auth.AuthPrincipal principal) {
        Long targetSchoolId = resolveTargetSchoolId(principal);
        BibliographicTitle title = titleRepository.findById(titleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Title not found: " + titleId));

        if (principal != null && !principal.isSuperAdmin() && !principal.canManageSchool(title.getSchoolId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No tienes permisos para agregar ejemplares a un título de otra biblioteca");
        }
        if (targetSchoolId == null) {
            targetSchoolId = title.getSchoolId();
        }

        String inscription = req != null ? req.inscriptionNumber() : null;
        String shelf = req != null ? req.shelfLocation() : null;
        BookCopy saved = createCopyEntity(title, inscription, shelf, targetSchoolId);
        return toCopyResponse(saved);
    }

    private Long resolveTargetSchoolId(com.bibliomesh.auth.AuthPrincipal principal) {
        if (principal == null || principal.isSuperAdmin()) {
            return principal != null ? principal.schoolId() : null;
        }
        if (principal.schoolId() == null) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Tu cuenta no tiene una biblioteca asignada");
        }
        return principal.schoolId();
    }

    private String nextSchoolInscription(Long schoolId) {
        return jdbcTemplate.query(
                """
                UPDATE schools
                SET last_inscription_seq = COALESCE(last_inscription_seq, 0) + 1
                WHERE id = ?
                RETURNING last_inscription_seq, COALESCE(seq_padding, 5) AS seq_padding
                """,
                rs -> {
                    if (!rs.next()) return null;
                    long seq = rs.getLong("last_inscription_seq");
                    int pad = Math.max(1, rs.getInt("seq_padding"));
                    return String.format("%0" + pad + "d", seq);
                },
                schoolId
        );
    }

    private BookCopy createCopyEntity(
            BibliographicTitle title,
            String requestedInscription,
            String shelfLocation,
            Long schoolId) {
        String inscription = trimOrNull(requestedInscription);
        if (inscription == null) {
            if (schoolId != null) {
                inscription = nextSchoolInscription(schoolId);
            }
            if (inscription == null) {
                LibrarySettings settings = settingsRepository.findSingletonForUpdate()
                        .orElseThrow(() -> new IllegalStateException("library_settings singleton row not initialized"));
                inscription = settings.nextInscriptionNumber();
                settingsRepository.save(settings);
            }
        } else if (copyRepository.existsByInscriptionNumberIgnoreCase(inscription)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Inscription number already exists: " + inscription);
        }

        BookCopy copy = new BookCopy();
        copy.setTitle(title);
        copy.setSchoolId(schoolId);
        copy.setInscriptionNumber(inscription);
        copy.setBarcode(inscription);
        copy.setStatus(CopyStatus.AVAILABLE);
        copy.setShelfLocation(trimOrNull(shelfLocation));
        return copyRepository.save(copy);
    }

   
    @Transactional(readOnly = true)
    public com.bibliomesh.catalog.CatalogDtos.PagedTitlesResponse searchTitles(
            String query, String schoolCode, int page, int size) {
        return searchTitles(query, schoolCode, false, false, false, page, size);
    }

    @Transactional(readOnly = true)
    public com.bibliomesh.catalog.CatalogDtos.PagedTitlesResponse searchTitles(
            String query,
            String schoolCode,
            boolean recreational,
            boolean recommended,
            boolean availableOnly,
            int page,
            int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        String cleanQuery = trimOrNull(query);
        String cleanSchool = trimOrNull(schoolCode);

        var pageable = org.springframework.data.domain.PageRequest.of(safePage, safeSize);
        var titlePage = titleRepository.searchPaged(
                cleanQuery, cleanSchool, recreational, recommended, availableOnly, pageable);

        List<BibliographicTitle> titles = titlePage.getContent();
        if (titles.isEmpty()) {
            return new com.bibliomesh.catalog.CatalogDtos.PagedTitlesResponse(
                    List.of(), titlePage.getNumber(), titlePage.getSize(),
                    titlePage.getTotalElements(), titlePage.getTotalPages());
        }

        List<Long> titleIds = titles.stream().map(t -> t.getId()).toList();
        java.util.Map<Long, List<BookCopy>> copiesByTitleId = copyRepository
                .findByTitleIdInOrderByInscriptionNumberAsc(titleIds)
                .stream()
                .collect(java.util.stream.Collectors.groupingBy(c -> c.getTitle().getId()));

        List<TitleResponse> items = titles.stream()
                .map(t -> toTitleResponse(t, copiesByTitleId.getOrDefault(t.getId(), List.of())))
                .toList();

        return new com.bibliomesh.catalog.CatalogDtos.PagedTitlesResponse(
                items,
                titlePage.getNumber(),
                titlePage.getSize(),
                titlePage.getTotalElements(),
                titlePage.getTotalPages());
    }

    @Transactional(readOnly = true)
    public TitleResponse getTitle(Long titleId) {
        BibliographicTitle title = titleRepository.findById(titleId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Title not found: " + titleId));
        return toTitleResponse(title, copyRepository.findByTitleIdOrderByInscriptionNumberAsc(titleId));
    }

    @Transactional(readOnly = true)
    public LibrarySettingsResponse getSettings() {
        LibrarySettings settings = settingsRepository.findById((short) 1)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Library settings missing"));
        return toSettingsResponse(settings);
    }

    @Transactional
    public LibrarySettingsResponse updateSettings(UpdateSettingsRequest req) {
        LibrarySettings settings = settingsRepository.findSingletonForUpdate()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Library settings missing"));
        settings.setLibraryName(req.libraryName().trim());
        settings.setInscriptionPrefix(req.inscriptionPrefix().trim().toUpperCase());
        settings.setLogoUrl(trimOrNull(req.logoUrl()));
        settings.setDigitalLibraryDriveFolderId(trimOrNull(req.digitalLibraryDriveFolderId()));
        settings.setUpdatedAt(OffsetDateTime.now());
        return toSettingsResponse(settingsRepository.save(settings));
    }

    private static TitleResponse toTitleResponse(BibliographicTitle t, List<BookCopy> copies) {
        return new TitleResponse(
                t.getId(), t.getIsbn(), t.getTitle(), t.getSubtitle(), t.getPreferredTitle(),
                t.getAuthor(), t.getPublisher(), t.getPublicationPlace(), t.getPublicationYear(),
                t.getSeries(), t.getVolume(), t.getDeweyCode(), t.getCutterCode(),
                t.getDescriptors(), t.getSynopsis(), t.getGeneralNote(), t.getCoverUrl(),
                t.getMarcExtras(), copies.stream().map(CatalogService::toCopyResponse).toList(),
                t.getCreatedAt());
    }

    private static BookCopyResponse toCopyResponse(BookCopy c) {
        return new BookCopyResponse(
                c.getId(),
                c.getInscriptionNumber(),
                c.getBarcode(),
                c.getStatus(),
                c.getShelfLocation(),
                c.isQueuedForLabel(),
                c.getPhysicalCondition(),
                c.getUnavailableReason(),
                c.getUnavailableNotes(),
                c.isInLibrary());
    }
    
    private static LibrarySettingsResponse toSettingsResponse(LibrarySettings s) {
        return new LibrarySettingsResponse(
                s.getLibraryCode(), s.getLibraryName(), s.getInscriptionPrefix(),
                s.getInscriptionSequence(), s.getLogoUrl(), s.getDigitalLibraryDriveFolderId());
    }

    private static String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    @Transactional
    public BookCopyResponse updateCopyStatus(
            Long copyId,
            UpdateCopyStatusRequest request,
            com.bibliomesh.auth.AuthPrincipal principal) {
        BookCopy copy = copyRepository.findById(copyId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ejemplar no encontrado: " + copyId));

        if (!principal.canManageSchool(copy.getSchoolId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permisos sobre esta escuela");
        }

        copy.setStatus(request.status());
        if (request.status() == CopyStatus.AVAILABLE) {
            copy.setUnavailableReason(null);
            copy.setUnavailableNotes(null);
        } else {
            copy.setUnavailableReason(request.unavailableReason());
            copy.setUnavailableNotes(request.unavailableNotes());
        }

        if (request.physicalCondition() != null) {
            copy.setPhysicalCondition(request.physicalCondition());
        }
        if (request.inLibrary() != null) {
            copy.setInLibrary(request.inLibrary());
            copy.setLastInventoryCheckAt(java.time.OffsetDateTime.now());
        }

        copy.setUpdatedAt(java.time.OffsetDateTime.now());
        BookCopy saved = copyRepository.save(copy);
        return toCopyResponse(saved);
    }

    @Transactional(readOnly = true)
    public com.bibliomesh.catalog.CatalogDtos.PagedAudiovisualsResponse searchAudiovisuals(
            String query, String schoolCode, int page, int size) {
        int safePage = Math.max(0, page);
        int safeSize = Math.min(Math.max(1, size), 100);
        var pageable = org.springframework.data.domain.PageRequest.of(safePage, safeSize);
        var resPage = audiovisualRepository.searchPaged(
                trimOrNull(query), trimOrNull(schoolCode), pageable);

        var items = resPage.getContent().stream()
                .map(ar -> new com.bibliomesh.catalog.CatalogDtos.AudiovisualResponse(
                        ar.getId(),
                        ar.getInscriptionNumber(),
                        ar.getItemType(),
                        ar.getDescription(),
                        ar.getAuthor(),
                        ar.getPublisher(),
                        ar.getCountry(),
                        ar.getPublicationYear()))
                .toList();

        return new com.bibliomesh.catalog.CatalogDtos.PagedAudiovisualsResponse(
                items,
                resPage.getNumber(),
                resPage.getSize(),
                resPage.getTotalElements(),
                resPage.getTotalPages());
    }

    @Transactional
    public TitleResponse updateTitle(
            Long titleId,
            CatalogDtos.UpdateTitleRequest req,
            com.bibliomesh.auth.AuthPrincipal principal) {
        BibliographicTitle entity = titleRepository.findById(titleId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Title not found: " + titleId));

        if (principal == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Se requiere autenticación");
        }
        if (!principal.isSuperAdmin() && !principal.canManageSchool(entity.getSchoolId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No tienes permisos para editar títulos de otra biblioteca");
        }

        entity.setTitle(req.title().trim());
        entity.setAuthor(trimOrNull(req.author()));
        entity.setIsbn(trimOrNull(req.isbn()));
        entity.setPublisher(trimOrNull(req.publisher()));
        entity.setPublicationYear(trimOrNull(req.publicationYear()));
        entity.setDeweyCode(trimOrNull(req.deweyCode()));
        entity.setCutterCode(trimOrNull(req.cutterCode()));
        entity.setCoverUrl(trimOrNull(req.coverUrl()));
        entity.setSynopsis(trimOrNull(req.synopsis()));

        titleRepository.save(entity);
        return getTitle(titleId);
    }

    @Transactional
    public CatalogDtos.AudiovisualResponse createAudiovisual(
            CatalogDtos.SaveAudiovisualRequest req,
            com.bibliomesh.auth.AuthPrincipal principal) {
        Long schoolId = resolveAudiovisualSchoolId(req.schoolCode(), principal);
        String inscription = req.inscriptionNumber().trim();

        if (audiovisualRepository.existsByInscriptionNumberIgnoreCase(inscription)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Ya existe un recurso con la inscripción: " + inscription);
        }

        AudiovisualResource ar = new AudiovisualResource();
        ar.setSchoolId(schoolId);
        ar.setInscriptionNumber(inscription);
        ar.setItemType(req.itemType().trim());
        ar.setDescription(trimOrNull(req.description()));
        ar.setAuthor(trimOrNull(req.author()));
        ar.setPublisher(trimOrNull(req.publisher()));
        ar.setCountry(trimOrNull(req.country()));
        ar.setPublicationYear(trimOrNull(req.publicationYear()));

        return toAudiovisualResponse(audiovisualRepository.save(ar));
    }

    @Transactional
    public CatalogDtos.AudiovisualResponse updateAudiovisual(
            Long id,
            CatalogDtos.SaveAudiovisualRequest req,
            com.bibliomesh.auth.AuthPrincipal principal) {
        AudiovisualResource ar = audiovisualRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Recurso audiovisual no encontrado: " + id));

        if (principal != null && !principal.isSuperAdmin() && !principal.canManageSchool(ar.getSchoolId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No tienes permisos para editar este recurso (pertenece a otra biblioteca)");
        }

        String inscription = req.inscriptionNumber().trim();
        if (audiovisualRepository.existsByInscriptionNumberIgnoreCaseAndIdNot(inscription, id)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Ya existe otro recurso con la inscripción: " + inscription);
        }

        ar.setInscriptionNumber(inscription);
        ar.setItemType(req.itemType().trim());
        ar.setDescription(trimOrNull(req.description()));
        ar.setAuthor(trimOrNull(req.author()));
        ar.setPublisher(trimOrNull(req.publisher()));
        ar.setCountry(trimOrNull(req.country()));
        ar.setPublicationYear(trimOrNull(req.publicationYear()));

        return toAudiovisualResponse(audiovisualRepository.save(ar));
    }

    private Long resolveAudiovisualSchoolId(
            String schoolCode,
            com.bibliomesh.auth.AuthPrincipal principal) {
        if (principal != null && !principal.isSuperAdmin()) {
            return resolveTargetSchoolId(principal);
        }
        String cleanCode = trimOrNull(schoolCode);
        if (cleanCode != null) {
            Long found = jdbcTemplate.query(
                    "SELECT id FROM schools WHERE UPPER(code) = UPPER(?)",
                    rs -> rs.next() ? rs.getObject("id", Long.class) : null,
                    cleanCode);
            if (found != null) return found;
        }
        if (principal != null && principal.schoolId() != null) {
            return principal.schoolId();
        }
        Long fallback = jdbcTemplate.query(
                "SELECT id FROM schools ORDER BY id ASC LIMIT 1",
                rs -> rs.next() ? rs.getObject("id", Long.class) : null);
        if (fallback == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Selecciona una biblioteca antes de crear el recurso");
        }
        return fallback;
    }

    private static CatalogDtos.AudiovisualResponse toAudiovisualResponse(AudiovisualResource ar) {
        return new CatalogDtos.AudiovisualResponse(
                ar.getId(),
                ar.getInscriptionNumber(),
                ar.getItemType(),
                ar.getDescription(),
                ar.getAuthor(),
                ar.getPublisher(),
                ar.getCountry(),
                ar.getPublicationYear());
    }
}