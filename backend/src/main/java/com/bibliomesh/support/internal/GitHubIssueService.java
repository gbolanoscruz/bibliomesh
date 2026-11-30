package com.bibliomesh.support.internal;

import com.bibliomesh.support.SupportDtos.CreateSupportIssueRequest;
import com.bibliomesh.support.SupportDtos.SupportIssueResponse;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GitHubIssueService {

    private static final Logger log = LoggerFactory.getLogger(GitHubIssueService.class);
    private static final int MAX_REQUESTS_PER_WINDOW = 5;
    private static final long WINDOW_SECONDS = 900; // 15 minutos

    private final RestClient githubClient;
    private final String githubToken;
    private final String owner;
    private final String repoName;
    private final ConcurrentHashMap<String, List<Instant>> rateLimitMap = new ConcurrentHashMap<>();

    public GitHubIssueService(
            @Value("${app.github.token:}") String githubToken,
            @Value("${app.github.repo:gbolanoscruz/bibliomesh}") String githubRepo) {
        this.githubToken = githubToken != null ? githubToken.trim() : "";
        String[] parts = githubRepo.trim().split("/");
        this.owner = parts.length == 2 ? parts[0] : "gbolanoscruz";
        this.repoName = parts.length == 2 ? parts[1] : "bibliomesh";
        this.githubClient = RestClient.builder()
                .baseUrl("https://api.github.com")
                .defaultHeader(HttpHeaders.ACCEPT, "application/vnd.github+json")
                .defaultHeader("X-GitHub-Api-Version", "2022-11-28")
                .defaultHeader(HttpHeaders.USER_AGENT, "BiblioMesh-Support")
                .build();
    }

    public SupportIssueResponse createIssue(CreateSupportIssueRequest req, String clientIp) {
        // Honeypot: si un bot llena el campo oculto, responde OK sin tocar GitHub
        if (req.website() != null && !req.website().isBlank()) {
            return new SupportIssueResponse(0, "https://github.com/" + owner + "/" + repoName + "/issues");
        }

        enforceRateLimit(clientIp);

        if (githubToken.isEmpty()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "El envío directo no está configurado en el servidor. Usa el enlace directo a GitHub.");
        }

        String category = req.category().trim().toUpperCase();
        String label = switch (category) {
            case "BUG" -> "bug";
            case "ENHANCEMENT" -> "enhancement";
            default -> "question";
        };
        String prefix = switch (category) {
            case "BUG" -> "[Fallo] ";
            case "ENHANCEMENT" -> "[Sugerencia] ";
            default -> "[Pregunta] ";
        };

        String body = """
                ### Descripción
                %s

                ---
                **Contexto automático (BiblioMesh)**
                - **Tipo:** %s
                - **Biblioteca:** %s
                - **Pestaña:** %s
                - **Rol:** %s
                - **Contacto opcional:** %s
                """.formatted(
                req.description().trim(),
                category,
                safeText(req.schoolCode(), "Todas / No seleccionada"),
                safeText(req.currentTab(), "catalog"),
                safeText(req.userRole(), "LECTOR"),
                safeText(req.contact(), "No proporcionado"));

        Map<String, Object> payload = Map.of(
                "title", prefix + req.title().trim(),
                "body", body,
                "labels", List.of(label));

        try {
            GitHubCreatedIssue created = githubClient.post()
                    .uri("/repos/{owner}/{repo}/issues", owner, repoName)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + githubToken)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(GitHubCreatedIssue.class);

            if (created == null || created.html_url() == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "GitHub no devolvió el enlace del reporte.");
            }
            return new SupportIssueResponse(created.number(), created.html_url());
        } catch (ResponseStatusException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Error creating GitHub support issue: {}", ex.getMessage());
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "No se pudo crear el reporte en GitHub. Intenta de nuevo o usa el enlace directo.");
        }
    }

    private void enforceRateLimit(String clientIp) {
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp;
        Instant cutoff = Instant.now().minusSeconds(WINDOW_SECONDS);

        rateLimitMap.compute(key, (k, timestamps) -> {
            List<Instant> recent = new ArrayList<>();
            if (timestamps != null) {
                for (Instant ts : timestamps) {
                    if (ts.isAfter(cutoff)) {
                        recent.add(ts);
                    }
                }
            }
            if (recent.size() >= MAX_REQUESTS_PER_WINDOW) {
                throw new ResponseStatusException(
                        HttpStatus.TOO_MANY_REQUESTS,
                        "Has enviado varios reportes seguidos. Espera unos minutos antes de enviar otro.");
            }
            recent.add(Instant.now());
            return recent;
        });
    }

    private static String safeText(String val, String fallback) {
        if (val == null || val.isBlank()) return fallback;
        return val.trim();
    }

    private record GitHubCreatedIssue(Integer number, String html_url) {}
}