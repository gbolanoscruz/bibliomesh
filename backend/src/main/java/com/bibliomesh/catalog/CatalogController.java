package com.bibliomesh.catalog;

import com.bibliomesh.auth.AuthTokenVerifier;
import com.bibliomesh.catalog.CatalogDtos.AddCopyRequest;
import com.bibliomesh.catalog.CatalogDtos.BookCopyResponse;
import com.bibliomesh.catalog.CatalogDtos.CreateTitleRequest;
import com.bibliomesh.catalog.CatalogDtos.IsbnLookupResponse;
import com.bibliomesh.catalog.CatalogDtos.LibrarySettingsResponse;
import com.bibliomesh.catalog.CatalogDtos.PagedAudiovisualsResponse;
import com.bibliomesh.catalog.CatalogDtos.PagedTitlesResponse;
import com.bibliomesh.catalog.CatalogDtos.TitleResponse;
import com.bibliomesh.catalog.CatalogDtos.UpdateCopyStatusRequest;
import com.bibliomesh.catalog.CatalogDtos.UpdateSettingsRequest;
import com.bibliomesh.catalog.internal.CatalogService;
import com.bibliomesh.catalog.internal.IsbnLookupService;
import com.bibliomesh.catalog.CatalogDtos.UpdateTitleRequest;
import com.bibliomesh.catalog.CatalogDtos.AudiovisualResponse;
import com.bibliomesh.catalog.CatalogDtos.SaveAudiovisualRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/catalog")
public class CatalogController {

    private final CatalogService catalogService;
    private final IsbnLookupService isbnLookupService;
    private final AuthTokenVerifier authTokenVerifier;

    public CatalogController(
            CatalogService catalogService,
            IsbnLookupService isbnLookupService,
            AuthTokenVerifier authTokenVerifier) {
        this.catalogService = catalogService;
        this.isbnLookupService = isbnLookupService;
        this.authTokenVerifier = authTokenVerifier;
    }

    @PatchMapping("/copies/{copyId}/status")
    public BookCopyResponse updateCopyStatus(
            @PathVariable Long copyId,
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody UpdateCopyStatusRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return catalogService.updateCopyStatus(copyId, request, principal);
    }

    @GetMapping("/isbn/{isbn}")
    public IsbnLookupResponse lookupIsbn(@PathVariable String isbn) {
        try {
            return isbnLookupService.lookup(isbn);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @GetMapping("/titles/{id}")
    public TitleResponse getTitle(@PathVariable Long id) {
        return catalogService.getTitle(id);
    }

    @PostMapping("/titles")
    @ResponseStatus(HttpStatus.CREATED)
    public TitleResponse createTitle(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody CreateTitleRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return catalogService.createTitleWithFirstCopy(request, principal);
    }

    @PutMapping("/titles/{id}")
    public TitleResponse updateTitle(
            @PathVariable Long id,
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody UpdateTitleRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return catalogService.updateTitle(id, request, principal);
    }

    @PostMapping("/titles/{id}/copies")
    @ResponseStatus(HttpStatus.CREATED)
    public BookCopyResponse addCopy(
            @PathVariable Long id,
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody(required = false) AddCopyRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return catalogService.addCopy(id, request, principal);
    }

    @GetMapping("/settings")
    public LibrarySettingsResponse getSettings() {
        return catalogService.getSettings();
    }

    @PutMapping("/settings")
    public LibrarySettingsResponse updateSettings(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody UpdateSettingsRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        if (!principal.isSuperAdmin()) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Solo SUPER_ADMIN puede editar la configuración global");
        }
        return catalogService.updateSettings(request);
    }

    @GetMapping("/audiovisuals")
    public PagedAudiovisualsResponse searchAudiovisuals(
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(name = "school", required = false) String school,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "24") int size) {
        return catalogService.searchAudiovisuals(query, school, page, size);
    }

    @PostMapping("/audiovisuals")
    @ResponseStatus(HttpStatus.CREATED)
    public AudiovisualResponse createAudiovisual(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody SaveAudiovisualRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return catalogService.createAudiovisual(request, principal);
    }

    @PutMapping("/audiovisuals/{id}")
    public AudiovisualResponse updateAudiovisual(
            @PathVariable Long id,
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody SaveAudiovisualRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return catalogService.updateAudiovisual(id, request, principal);
    }

    @GetMapping("/titles")
    public PagedTitlesResponse searchTitles(
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(name = "school", required = false) String school,
            @RequestParam(name = "recreational", defaultValue = "false") boolean recreational,
            @RequestParam(name = "recommended", defaultValue = "false") boolean recommended,
            @RequestParam(name = "availableOnly", defaultValue = "false") boolean availableOnly,
            @RequestParam(name = "page", defaultValue = "0") int page,
            @RequestParam(name = "size", defaultValue = "24") int size) {
        return catalogService.searchTitles(
                query, school, recreational, recommended, availableOnly, page, size);
    }
}