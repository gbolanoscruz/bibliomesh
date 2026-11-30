package com.bibliomesh.catalog.internal;

import com.bibliomesh.catalog.CatalogDtos.IsbnLookupResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class IsbnLookupService {

    private static final Logger log = LoggerFactory.getLogger(IsbnLookupService.class);
    private static final String GOOGLE_BOOKS_BASE = "https://www.googleapis.com/books/v1";
    private static final String OPEN_LIBRARY_BASE = "https://openlibrary.org";
    private static final String CROSSREF_BASE = "https://api.crossref.org";

    private final BibliographicTitleRepository titleRepository;
    private final BookCopyRepository copyRepository;
    private final RestClient googleBooksClient;
    private final RestClient openLibraryClient;
    private final RestClient crossrefClient;

    @Autowired
    public IsbnLookupService(
            BibliographicTitleRepository titleRepository,
            BookCopyRepository copyRepository) {
        this(
                titleRepository,
                copyRepository,
                RestClient.create(GOOGLE_BOOKS_BASE),
                RestClient.create(OPEN_LIBRARY_BASE),
                RestClient.create(CROSSREF_BASE));
    }

    IsbnLookupService(
            BibliographicTitleRepository titleRepository,
            BookCopyRepository copyRepository,
            RestClient googleBooksClient,
            RestClient openLibraryClient) {
        this(
                titleRepository,
                copyRepository,
                googleBooksClient,
                openLibraryClient,
                RestClient.create(CROSSREF_BASE));
    }

    IsbnLookupService(
            BibliographicTitleRepository titleRepository,
            BookCopyRepository copyRepository,
            RestClient googleBooksClient,
            RestClient openLibraryClient,
            RestClient crossrefClient) {
        this.titleRepository = titleRepository;
        this.copyRepository = copyRepository;
        this.googleBooksClient = googleBooksClient;
        this.openLibraryClient = openLibraryClient;
        this.crossrefClient = crossrefClient;
    }

    public String normalizeIsbn(String rawIsbn) {
        if (rawIsbn == null) {
            return "";
        }
        return rawIsbn.replaceAll("[^0-9Xx]", "").toUpperCase();
    }

    public IsbnLookupResponse lookup(String rawIsbn) {
        String isbn = normalizeIsbn(rawIsbn);
        if (isbn.length() != 10 && isbn.length() != 13) {
            throw new IllegalArgumentException("ISBN must contain 10 or 13 characters: " + rawIsbn);
        }

        List<String> candidates = buildIsbnCandidates(isbn);

        // 1. Catálogo local (verifica tanto ISBN-13 como ISBN-10)
        for (String candidate : candidates) {
            Optional<BibliographicTitle> existing = titleRepository.findFirstByIsbn(candidate);
            if (existing.isPresent()) {
                BibliographicTitle title = existing.get();
                long copies = copyRepository.countByTitleId(title.getId());
                return new IsbnLookupResponse(
                        isbn, true, "LOCAL_CATALOG", true, title.getId(), copies,
                        title.getTitle(), title.getSubtitle(), title.getAuthor(),
                        title.getPublisher(), title.getPublicationYear(),
                        title.getDescriptors(), title.getSynopsis(), title.getCoverUrl());
            }
        }

        // 2. Google Books
        for (String candidate : candidates) {
            Optional<ExternalMetadata> google = fetchFromGoogleBooks(candidate);
            if (google.isPresent()) {
                ExternalMetadata meta = google.get();
                String cover = meta.coverUrl();
                if (cover == null || cover.isBlank()) {
                    cover = fetchFromOpenLibrary(candidate)
                            .map(meta2 -> meta2.coverUrl())
                            .orElse(null);
                }
                return toFoundResponse(isbn, "GOOGLE_BOOKS", meta, cover);
            }
        }

        // 3. Open Library (Books API)
        for (String candidate : candidates) {
            Optional<ExternalMetadata> openLib = fetchFromOpenLibrary(candidate);
            if (openLib.isPresent()) {
                return toFoundResponse(isbn, "OPEN_LIBRARY", openLib.get(), openLib.get().coverUrl());
            }
        }

        // 4. Open Library (Search API — cubre ediciones que /api/books omite)
        for (String candidate : candidates) {
            Optional<ExternalMetadata> openLibSearch = fetchFromOpenLibrarySearch(candidate);
            if (openLibSearch.isPresent()) {
                return toFoundResponse(
                        isbn, "OPEN_LIBRARY_SEARCH", openLibSearch.get(), openLibSearch.get().coverUrl());
            }
        }

        // 5. Crossref (textos académicos, escolares y editoriales universitarias)
        for (String candidate : candidates) {
            Optional<ExternalMetadata> crossref = fetchFromCrossref(candidate);
            if (crossref.isPresent()) {
                return toFoundResponse(isbn, "CROSSREF", crossref.get(), crossref.get().coverUrl());
            }
        }

        return new IsbnLookupResponse(
                isbn, false, "NONE", false, null, 0,
                null, null, null, null, null, List.of(), null, null);
    }

    private static IsbnLookupResponse toFoundResponse(
            String isbn, String source, ExternalMetadata meta, String cover) {
        return new IsbnLookupResponse(
                isbn, true, source, false, null, 0,
                meta.title(), meta.subtitle(), meta.author(),
                meta.publisher(), meta.publicationYear(),
                meta.descriptors(), meta.synopsis(), cover);
    }

    private Optional<ExternalMetadata> fetchFromGoogleBooks(String isbn) {
        try {
            GoogleBooksResponse body = googleBooksClient.get()
                    .uri("/volumes?q=isbn:{isbn}", isbn)
                    .retrieve()
                    .body(GoogleBooksResponse.class);

            if (body == null || body.items() == null || body.items().isEmpty()) {
                return Optional.empty();
            }
            GoogleVolumeInfo info = body.items().getFirst().volumeInfo();
            if (info == null || info.title() == null) {
                return Optional.empty();
            }
            String author = info.authors() != null ? String.join(", ", info.authors()) : null;
            String year = extractYear(info.publishedDate());
            String cover = info.imageLinks() != null ? toHttps(info.imageLinks().thumbnail()) : null;
            List<String> categories = info.categories() != null ? info.categories() : List.of();

            return Optional.of(new ExternalMetadata(
                    info.title(), info.subtitle(), author,
                    info.publisher(), year, categories, info.description(), cover));
        } catch (Exception ex) {
            log.warn("Google Books lookup failed for ISBN {}: {}", isbn, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<ExternalMetadata> fetchFromOpenLibrary(String isbn) {
        try {
            String key = "ISBN:" + isbn;
            Map<String, OpenLibraryBook> response = openLibraryClient.get()
                    .uri("/api/books?bibkeys={key}&format=json&jscmd=data", key)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});

            if (response == null || !response.containsKey(key)) {
                return Optional.empty();
            }
            OpenLibraryBook book = response.get(key);
            if (book == null || book.title() == null) {
                return Optional.empty();
            }
            String author = book.authors() != null
                    ? String.join(", ", book.authors().stream().map(item -> item.name()).toList())
                    : null;
            String publisher = (book.publishers() != null && !book.publishers().isEmpty())
                    ? book.publishers().getFirst().name()
                    : null;
            List<String> subjects = book.subjects() != null
                    ? book.subjects().stream().map(item -> item.name()).limit(3).toList()
                    : List.of();
            String cover = book.cover() != null
                    ? (book.cover().large() != null ? book.cover().large() : book.cover().medium())
                    : null;

            return Optional.of(new ExternalMetadata(
                    book.title(), book.subtitle(), author,
                    publisher, extractYear(book.publish_date()), subjects, null, cover));
        } catch (Exception ex) {
            log.warn("Open Library lookup failed for ISBN {}: {}", isbn, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<ExternalMetadata> fetchFromOpenLibrarySearch(String isbn) {
        try {
            OpenLibrarySearchResponse response = openLibraryClient.get()
                    .uri("/search.json?isbn={isbn}&limit=1", isbn)
                    .retrieve()
                    .body(OpenLibrarySearchResponse.class);

            if (response == null || response.docs() == null || response.docs().isEmpty()) {
                return Optional.empty();
            }
            OpenLibrarySearchDoc doc = response.docs().getFirst();
            if (doc == null || doc.title() == null || doc.title().isBlank()) {
                return Optional.empty();
            }
            String author = (doc.author_name() != null && !doc.author_name().isEmpty())
                    ? String.join(", ", doc.author_name())
                    : null;
            String publisher = (doc.publisher() != null && !doc.publisher().isEmpty())
                    ? doc.publisher().getFirst()
                    : null;
            String year = doc.first_publish_year() != null
                    ? String.valueOf(doc.first_publish_year())
                    : null;
            List<String> subjects = doc.subject() != null
                    ? doc.subject().stream().limit(3).toList()
                    : List.of();
            String cover = doc.cover_i() != null
                    ? "https://covers.openlibrary.org/b/id/" + doc.cover_i() + "-L.jpg"
                    : null;

            return Optional.of(new ExternalMetadata(
                    doc.title(), doc.subtitle(), author,
                    publisher, year, subjects, null, cover));
        } catch (Exception ex) {
            log.warn("Open Library Search failed for ISBN {}: {}", isbn, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<ExternalMetadata> fetchFromCrossref(String isbn) {
        try {
            CrossrefResponse response = crossrefClient.get()
                    .uri("/works?filter=isbn:{isbn}&rows=1", isbn)
                    .retrieve()
                    .body(CrossrefResponse.class);

            if (response == null || response.message() == null
                    || response.message().items() == null || response.message().items().isEmpty()) {
                return Optional.empty();
            }
            CrossrefItem item = response.message().items().getFirst();
            if (item == null || item.title() == null || item.title().isEmpty()) {
                return Optional.empty();
            }
            String title = item.title().getFirst();
            String subtitle = (item.subtitle() != null && !item.subtitle().isEmpty())
                    ? item.subtitle().getFirst()
                    : null;
            String author = null;
            if (item.author() != null && !item.author().isEmpty()) {
                author = String.join(", ", item.author().stream()
                        .map(a -> ((a.given() != null ? a.given() + " " : "")
                                + (a.family() != null ? a.family() : "")).trim())
                        .filter(s -> !s.isEmpty())
                        .toList());
            }
            String year = null;
            if (item.issued() != null && item.issued().dateParts() != null
                    && !item.issued().dateParts().isEmpty()
                    && !item.issued().dateParts().getFirst().isEmpty()) {
                year = String.valueOf(item.issued().dateParts().getFirst().getFirst());
            }

            return Optional.of(new ExternalMetadata(
                    title, subtitle, author, item.publisher(), year, List.of(), null, null));
        } catch (Exception ex) {
            log.warn("Crossref lookup failed for ISBN {}: {}", isbn, ex.getMessage());
            return Optional.empty();
        }
    }

    private static List<String> buildIsbnCandidates(String isbn) {
        List<String> list = new ArrayList<>(2);
        list.add(isbn);
        String alt = convertIsbn(isbn);
        if (alt != null && !alt.equals(isbn)) {
            list.add(alt);
        }
        return list;
    }

    private static String convertIsbn(String isbn) {
        if (isbn.length() == 13 && isbn.startsWith("978")) {
            String core = isbn.substring(3, 12);
            int sum = 0;
            for (int i = 0; i < 9; i++) {
                int digit = core.charAt(i) - '0';
                if (digit < 0 || digit > 9) return null;
                sum += digit * (10 - i);
            }
            int check = (11 - (sum % 11)) % 11;
            return core + (check == 10 ? "X" : String.valueOf(check));
        }
        if (isbn.length() == 10) {
            String core = "978" + isbn.substring(0, 9);
            int sum = 0;
            for (int i = 0; i < 12; i++) {
                int digit = core.charAt(i) - '0';
                if (digit < 0 || digit > 9) return null;
                sum += digit * (i % 2 == 0 ? 1 : 3);
            }
            int check = (10 - (sum % 10)) % 10;
            return core + check;
        }
        return null;
    }

    private static String extractYear(String date) {
        if (date == null || date.length() < 4) {
            return date;
        }
        return date.replaceAll(".*?(\\d{4}).*", "$1");
    }

    private static String toHttps(String url) {
        return url != null ? url.replace("http://", "https://") : null;
    }

    private record ExternalMetadata(
            String title, String subtitle, String author, String publisher,
            String publicationYear, List<String> descriptors, String synopsis, String coverUrl) {}

    private record GoogleBooksResponse(List<GoogleItem> items) {}
    private record GoogleItem(GoogleVolumeInfo volumeInfo) {}
    private record GoogleVolumeInfo(
            String title, String subtitle, List<String> authors, String publisher,
            String publishedDate, String description, List<String> categories,
            GoogleImageLinks imageLinks) {}
    private record GoogleImageLinks(String thumbnail) {}

    private record OpenLibraryBook(
            String title, String subtitle, List<NamedItem> authors,
            List<NamedItem> publishers, String publish_date,
            List<NamedItem> subjects, OpenLibraryCover cover) {}
    private record NamedItem(String name) {}
    private record OpenLibraryCover(String medium, String large) {}

    private record OpenLibrarySearchResponse(List<OpenLibrarySearchDoc> docs) {}
    private record OpenLibrarySearchDoc(
            String title, String subtitle, List<String> author_name,
            List<String> publisher, Integer first_publish_year,
            List<String> subject, Long cover_i) {}

    private record CrossrefResponse(CrossrefMessage message) {}
    private record CrossrefMessage(List<CrossrefItem> items) {}
    private record CrossrefItem(
            List<String> title, List<String> subtitle, List<CrossrefAuthor> author,
            String publisher, CrossrefIssued issued) {}
    private record CrossrefAuthor(String given, String family) {}
    private record CrossrefIssued(
            @com.fasterxml.jackson.annotation.JsonProperty("date-parts") List<List<Integer>> dateParts) {}
}