package com.bibliomesh.catalog.internal;

import com.bibliomesh.catalog.CatalogDtos.IsbnLookupResponse;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class IsbnLookupService {

    private static final Pattern YEAR_PATTERN = Pattern.compile("\\d{4}");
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

        return lookupInLocalCatalog(isbn, candidates)
                .or(() -> lookupInGoogleBooks(isbn, candidates))
                .or(() -> lookupInProvider(isbn, candidates, "OPEN_LIBRARY", this::fetchFromOpenLibrary))
                .or(() -> lookupInProvider(isbn, candidates, "OPEN_LIBRARY_SEARCH", this::fetchFromOpenLibrarySearch))
                .or(() -> lookupInProvider(isbn, candidates, "CROSSREF", this::fetchFromCrossref))
                .orElseGet(() -> new IsbnLookupResponse(
                        isbn, false, "NONE", false, null, 0,
                        null, null, null, null, null, List.of(), null, null));
    }

    private Optional<IsbnLookupResponse> lookupInLocalCatalog(String isbn, List<String> candidates) {
        for (String candidate : candidates) {
            Optional<BibliographicTitle> existing = titleRepository.findFirstByIsbn(candidate);
            if (existing.isPresent()) {
                BibliographicTitle title = existing.get();
                long copies = copyRepository.countByTitleId(title.getId());
                return Optional.of(new IsbnLookupResponse(
                        isbn, true, "LOCAL_CATALOG", true, title.getId(), copies,
                        title.getTitle(), title.getSubtitle(), title.getAuthor(),
                        title.getPublisher(), title.getPublicationYear(),
                        title.getDescriptors(), title.getSynopsis(), title.getCoverUrl()));
            }
        }
        return Optional.empty();
    }

    private Optional<IsbnLookupResponse> lookupInGoogleBooks(String isbn, List<String> candidates) {
        for (String candidate : candidates) {
            Optional<ExternalMetadata> google = fetchFromGoogleBooks(candidate);
            if (google.isPresent()) {
                ExternalMetadata meta = google.get();
                String cover = resolveGoogleCover(candidate, meta.coverUrl());
                return Optional.of(toFoundResponse(isbn, "GOOGLE_BOOKS", meta, cover));
            }
        }
        return Optional.empty();
    }

    private String resolveGoogleCover(String candidate, String coverUrl) {
        if (coverUrl != null && !coverUrl.isBlank()) {
            return coverUrl;
        }
        ExternalMetadata fallback = fetchFromOpenLibrary(candidate).orElse(null);
        return fallback != null ? fallback.coverUrl() : null;
    }

    private Optional<IsbnLookupResponse> lookupInProvider(
            String isbn,
            List<String> candidates,
            String source,
            Function<String, Optional<ExternalMetadata>> fetcher) {
        for (String candidate : candidates) {
            Optional<ExternalMetadata> found = fetcher.apply(candidate);
            if (found.isPresent()) {
                ExternalMetadata meta = found.get();
                return Optional.of(toFoundResponse(isbn, source, meta, meta.coverUrl()));
            }
        }
        return Optional.empty();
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
            String author = joinAuthorNames(book.authors());
            String publisher = (book.publishers() != null && !book.publishers().isEmpty())
                    ? book.publishers().getFirst().name()
                    : null;
            List<String> subjects = extractSubjectNames(book.subjects());
            String cover = resolveOpenLibraryCover(book.cover());


            return Optional.of(new ExternalMetadata(
                    book.title(), book.subtitle(), author,
                    publisher, extractYear(book.publish_date()), subjects, null, cover));
        } catch (Exception ex) {
            log.warn("Open Library lookup failed for ISBN {}: {}", isbn, ex.getMessage());
            return Optional.empty();
        }
    }

    private static String joinAuthorNames(List<NamedItem> authors) {
        if (authors == null) {
            return null;
        }
        List<String> names = new ArrayList<>(authors.size());
        for (NamedItem item : authors) {
            if (item != null && item.name() != null) {
                names.add(item.name());
            }
        }
        return String.join(", ", names);
    }

    private static List<String> extractSubjectNames(List<NamedItem> subjects) {
        if (subjects == null) {
            return List.of();
        }
        List<String> names = new ArrayList<>(3);
        for (NamedItem item : subjects) {
            if (item != null && item.name() != null) {
                names.add(item.name());
                if (names.size() == 3) {
                    break;
                }
            }
        }
        return names;
    }

    private static String resolveOpenLibraryCover(OpenLibraryCover cover) {
        if (cover == null) {
            return null;
        }
        return cover.large() != null ? cover.large() : cover.medium();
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
            return mapOpenLibraryDoc(response.docs().getFirst());
        } catch (Exception ex) {
            log.warn("Open Library Search failed for ISBN {}: {}", isbn, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<ExternalMetadata> mapOpenLibraryDoc(OpenLibrarySearchDoc doc) {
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
            return mapCrossrefItem(response.message().items().getFirst());
        } catch (Exception ex) {
            log.warn("Crossref lookup failed for ISBN {}: {}", isbn, ex.getMessage());
            return Optional.empty();
        }
    }

    private Optional<ExternalMetadata> mapCrossrefItem(CrossrefItem item) {
        if (item == null || item.title() == null || item.title().isEmpty()) {
            return Optional.empty();
        }
        String title = item.title().getFirst();
        String subtitle = (item.subtitle() != null && !item.subtitle().isEmpty())
                ? item.subtitle().getFirst()
                : null;
        String author = formatCrossrefAuthors(item.author());
        String year = extractCrossrefYear(item.issued());

        return Optional.of(new ExternalMetadata(
                title, subtitle, author, item.publisher(), year, List.of(), null, null));
    }

    private static String formatCrossrefAuthors(List<CrossrefAuthor> authors) {
        if (authors == null || authors.isEmpty()) {
            return null;
        }
        return String.join(", ", authors.stream()
                .map(a -> ((a.given() != null ? a.given() + " " : "")
                        + (a.family() != null ? a.family() : "")).trim())
                .filter(s -> !s.isEmpty())
                .toList());
    }

    private static String extractCrossrefYear(CrossrefIssued issued) {
        if (issued == null || issued.dateParts() == null
                || issued.dateParts().isEmpty()
                || issued.dateParts().getFirst().isEmpty()) {
            return null;
        }
        return String.valueOf(issued.dateParts().getFirst().getFirst());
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
            return convertIsbn13To10(isbn);
        }
        if (isbn.length() == 10) {
            return convertIsbn10To13(isbn);
        }
        return null;
    }

    private static String convertIsbn13To10(String isbn) {
        String core = isbn.substring(3, 12);
        int sum = 0;
        for (int i = 0; i < 9; i++) {
            int digit = core.charAt(i) - '0';
            if (digit < 0 || digit > 9) {
                return null;
            }
            sum += digit * (10 - i);
        }
        int check = (11 - (sum % 11)) % 11;
        return core + (check == 10 ? "X" : String.valueOf(check));
    }

    private static String convertIsbn10To13(String isbn) {
        String core = "978" + isbn.substring(0, 9);
        int sum = 0;
        for (int i = 0; i < 12; i++) {
            int digit = core.charAt(i) - '0';
            if (digit < 0 || digit > 9) {
                return null;
            }
            sum += digit * (i % 2 == 0 ? 1 : 3);
        }
        int check = (10 - (sum % 10)) % 10;
        return core + check;
    }

    private static String extractYear(String date) {
        if (date == null || date.length() < 4) {
            return date;
        }
        Matcher matcher = YEAR_PATTERN.matcher(date);
        return matcher.find() ? matcher.group() : date;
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
            @JsonProperty("date-parts") List<List<Integer>> dateParts) {}
}