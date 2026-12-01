package com.bibliomesh.interlibrary;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.bibliomesh.auth.AuthDtos.AdminSessionResponse;
import com.bibliomesh.auth.AuthDtos.LoginRequest;
import com.bibliomesh.auth.internal.PasswordService;
import com.bibliomesh.interlibrary.InterlibraryDtos.ApproveIllRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.CreateIllRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.IllLoanResponse;
import com.bibliomesh.interlibrary.InterlibraryDtos.IllStatus;
import com.bibliomesh.interlibrary.InterlibraryDtos.NotesRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.PartnerAvailabilityItem;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.TestPropertySource;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.postgresql.PostgreSQLContainer;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Testcontainers
@TestPropertySource(properties = {
    "spring.flyway.enabled=true",
    "spring.jpa.hibernate.ddl-auto=validate",
    "app.jwt.secret=test-secret-key-at-least-32-characters-long!",
    "app.auth.bootstrap-email=superadmin@bibliomesh.test",
    "app.auth.bootstrap-password=SuperSecureTestPass123!",
    "app.auth.bootstrap-name=Test Super Admin"
})
class InterlibraryIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer postgres = new PostgreSQLContainer("postgres:17-alpine");

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private PasswordService passwordService;

    private Long schoolAId;
    private Long schoolBId;
    private Long titleInSchoolBId;
    private Long copyInSchoolBId;
    private String tokenSchoolA;
    private String tokenSchoolB;

    private RestClient client() {
        return RestClient.create("http://localhost:" + port);
    }

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("DELETE FROM interlibrary_loans");
        jdbcTemplate.execute("DELETE FROM book_copies");
        jdbcTemplate.execute("DELETE FROM bibliographic_titles");
        jdbcTemplate.execute("DELETE FROM admin_users WHERE email <> 'superadmin@bibliomesh.test'");
        jdbcTemplate.execute("DELETE FROM schools");

        schoolAId = jdbcTemplate.queryForObject(
                "INSERT INTO schools (code, name, active) VALUES ('ESC-HOL', 'Escuela Holanda', TRUE) RETURNING id",
                Long.class);
        schoolBId = jdbcTemplate.queryForObject(
                "INSERT INTO schools (code, name, active) VALUES ('ESC-NOR', 'Escuela Norte', TRUE) RETURNING id",
                Long.class);

        String hash = passwordService.hash("LibPass123!");
        jdbcTemplate.update(
                """
                INSERT INTO admin_users (email, password_hash, full_name, role, school_id, active)
                VALUES ('biblio.holanda@test.cr', ?, 'Bibliotecaria Holanda', 'SCHOOL_ADMIN', ?, TRUE),
                       ('biblio.norte@test.cr', ?, 'Bibliotecaria Norte', 'SCHOOL_ADMIN', ?, TRUE)
                """,
                hash, schoolAId, hash, schoolBId);

        // Título propio en Escuela A (no debe salir cuando Escuela A busca en socias)
        Long titleInSchoolAId = jdbcTemplate.queryForObject(
                """
                INSERT INTO bibliographic_titles (school_id, isbn, title, author)
                VALUES (?, '9780000000001', 'El Principito Local', 'Antoine de Saint-Exupery')
                RETURNING id
                """,
                Long.class,
                schoolAId);
        jdbcTemplate.update(
                """
                INSERT INTO book_copies (title_id, school_id, inscription_number, barcode, status, physical_condition, in_library)
                VALUES (?, ?, 'HOL-00001', 'HOL-00001', 'AVAILABLE', 'GOOD', TRUE)
                """,
                titleInSchoolAId, schoolAId);

        // Título disponible en Escuela B (socia)
        titleInSchoolBId = jdbcTemplate.queryForObject(
                """
                INSERT INTO bibliographic_titles (school_id, isbn, title, author)
                VALUES (?, '9780156013987', 'El Principito Ilustrado', 'Antoine de Saint-Exupery')
                RETURNING id
                """,
                Long.class,
                schoolBId);
        copyInSchoolBId = jdbcTemplate.queryForObject(
                """
                INSERT INTO book_copies (title_id, school_id, inscription_number, barcode, status, physical_condition, in_library)
                VALUES (?, ?, 'NOR-00001', 'NOR-00001', 'AVAILABLE', 'EXCELLENT', TRUE)
                RETURNING id
                """,
                Long.class,
                titleInSchoolBId, schoolBId);

        tokenSchoolA = login("biblio.holanda@test.cr", "LibPass123!");
        tokenSchoolB = login("biblio.norte@test.cr", "LibPass123!");
    }

    private String login(String email, String password) {
        AdminSessionResponse session = client()
                .post()
                .uri("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .body(new LoginRequest(email, password))
                .retrieve()
                .body(AdminSessionResponse.class);
        assertThat(session).isNotNull();
        return session.token();
    }

    @Test
    void fullInterlibraryCustodyLifecycleUpdatesCopyStatusAndCompletes() {
        // 1. Escuela A busca disponibilidad en escuelas socias (insensible a acentos/mayúsculas)
        List<PartnerAvailabilityItem> availability = client()
                .get()
                .uri("/api/interlibrary/availability?q=principito")
                .header("Authorization", "Bearer " + tokenSchoolA)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {});

        assertThat(availability).hasSize(1);
        assertThat(availability.getFirst().lendingSchoolCode()).isEqualTo("ESC-NOR");
        assertThat(availability.getFirst().availableCopies()).isEqualTo(1L);

        // 2. Escuela A crea la solicitud
        IllLoanResponse requested = client()
                .post()
                .uri("/api/interlibrary/loans")
                .header("Authorization", "Bearer " + tokenSchoolA)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new CreateIllRequest(schoolBId, titleInSchoolBId, LocalDate.now().plusDays(14), "Para club de lectura", null))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(requested).isNotNull();
        assertThat(requested.status()).isEqualTo(IllStatus.REQUESTED);
        assertThat(requested.direction()).isEqualTo("OUTGOING");
        assertThat(requested.requestCode()).startsWith("ILL-");

        // 3. Escuela B ve la solicitud en INCOMING y la aprueba (asigna ejemplar automáticamente)
        List<IllLoanResponse> incomingB = client()
                .get()
                .uri("/api/interlibrary/loans?direction=INCOMING")
                .header("Authorization", "Bearer " + tokenSchoolB)
                .retrieve()
                .body(new ParameterizedTypeReference<>() {});

        assertThat(incomingB).hasSize(1);
        assertThat(incomingB.getFirst().direction()).isEqualTo("INCOMING");

        IllLoanResponse approved = client()
                .post()
                .uri("/api/interlibrary/loans/" + requested.id() + "/approve")
                .header("Authorization", "Bearer " + tokenSchoolB)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new ApproveIllRequest(null, LocalDate.now().plusDays(14), "Listo para retirar"))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(approved).isNotNull();
        assertThat(approved.status()).isEqualTo(IllStatus.APPROVED);
        assertThat(approved.copyId()).isEqualTo(copyInSchoolBId);
        assertThat(approved.copyInscriptionNumber()).isEqualTo("NOR-00001");

        // 4. Escuela B despacha el ejemplar -> book_copies pasa a LOANED_INTERLIBRARY
        IllLoanResponse dispatched = client()
                .post()
                .uri("/api/interlibrary/loans/" + requested.id() + "/dispatch")
                .header("Authorization", "Bearer " + tokenSchoolB)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new NotesRequest("Entregado con mensajero"))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(dispatched).isNotNull();
        assertThat(dispatched.status()).isEqualTo(IllStatus.LOANED_INTERLIBRARY);
        assertThat(fetchCopyStatus(copyInSchoolBId)).isEqualTo("LOANED_INTERLIBRARY");

        // 5. Escuela A confirma recepción
        IllLoanResponse received = client()
                .post()
                .uri("/api/interlibrary/loans/" + requested.id() + "/receive")
                .header("Authorization", "Bearer " + tokenSchoolA)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new NotesRequest("Recibido en buen estado"))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(received).isNotNull();
        assertThat(received.status()).isEqualTo(IllStatus.RECEIVED);

        // 6. Escuela A marca devolución hacia origen
        IllLoanResponse returned = client()
                .post()
                .uri("/api/interlibrary/loans/" + requested.id() + "/return")
                .header("Authorization", "Bearer " + tokenSchoolA)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new NotesRequest("Enviado de regreso"))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(returned).isNotNull();
        assertThat(returned.status()).isEqualTo(IllStatus.RETURNED_TO_ORIGIN);

        // 7. Escuela B completa el ciclo -> book_copies vuelve a AVAILABLE
        IllLoanResponse completed = client()
                .post()
                .uri("/api/interlibrary/loans/" + requested.id() + "/complete")
                .header("Authorization", "Bearer " + tokenSchoolB)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new NotesRequest("Reingresado a estantería"))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(completed).isNotNull();
        assertThat(completed.status()).isEqualTo(IllStatus.COMPLETED);
        assertThat(completed.completedAt()).isNotNull();
        assertThat(fetchCopyStatus(copyInSchoolBId)).isEqualTo("AVAILABLE");
    }

    @Test
    void enforcesAuthSchoolBoundariesAndRejectionCancellation() {
        // Sin token -> 401
        assertThatThrownBy(() ->
                client().get().uri("/api/interlibrary/loans").retrieve().toBodilessEntity())
                .isInstanceOf(HttpClientErrorException.class)
                .satisfies(ex -> assertThat(((HttpClientErrorException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.UNAUTHORIZED));

        // Solicitar a la propia escuela -> 400
        assertThatThrownBy(() ->
                client()
                        .post()
                        .uri("/api/interlibrary/loans")
                        .header("Authorization", "Bearer " + tokenSchoolB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(new CreateIllRequest(schoolBId, titleInSchoolBId, null, null, null))
                        .retrieve()
                        .toBodilessEntity())
                .isInstanceOf(HttpClientErrorException.class)
                .satisfies(ex -> assertThat(((HttpClientErrorException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.BAD_REQUEST));

        // Escuela A crea solicitud y trata de aprobarla ella misma -> 403
        IllLoanResponse loan = client()
                .post()
                .uri("/api/interlibrary/loans")
                .header("Authorization", "Bearer " + tokenSchoolA)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new CreateIllRequest(schoolBId, titleInSchoolBId, null, "Prueba permisos", null))
                .retrieve()
                .body(IllLoanResponse.class);
        assertThat(loan).isNotNull();

        assertThatThrownBy(() ->
                client()
                        .post()
                        .uri("/api/interlibrary/loans/" + loan.id() + "/approve")
                        .header("Authorization", "Bearer " + tokenSchoolA)
                        .retrieve()
                        .toBodilessEntity())
                .isInstanceOf(HttpClientErrorException.class)
                .satisfies(ex -> assertThat(((HttpClientErrorException) ex).getStatusCode())
                        .isEqualTo(HttpStatus.FORBIDDEN));

        // Escuela B la rechaza -> REJECTED y ejemplar sigue AVAILABLE
        IllLoanResponse rejected = client()
                .post()
                .uri("/api/interlibrary/loans/" + loan.id() + "/reject")
                .header("Authorization", "Bearer " + tokenSchoolB)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new NotesRequest("Reservado para actividad interna"))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(rejected).isNotNull();
        assertThat(rejected.status()).isEqualTo(IllStatus.REJECTED);
        assertThat(fetchCopyStatus(copyInSchoolBId)).isEqualTo("AVAILABLE");

        // Nueva solicitud cancelada por la solicitante (Escuela A) -> CANCELLED
        IllLoanResponse loan2 = client()
                .post()
                .uri("/api/interlibrary/loans")
                .header("Authorization", "Bearer " + tokenSchoolA)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new CreateIllRequest(schoolBId, titleInSchoolBId, null, "Luego se cancela", null))
                .retrieve()
                .body(IllLoanResponse.class);
        assertThat(loan2).isNotNull();

        IllLoanResponse cancelled = client()
                .post()
                .uri("/api/interlibrary/loans/" + loan2.id() + "/cancel")
                .header("Authorization", "Bearer " + tokenSchoolA)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new NotesRequest("Ya conseguimos ejemplar"))
                .retrieve()
                .body(IllLoanResponse.class);

        assertThat(cancelled).isNotNull();
        assertThat(cancelled.status()).isEqualTo(IllStatus.CANCELLED);
    }

    private String fetchCopyStatus(Long copyId) {
        return jdbcTemplate.queryForObject(
                "SELECT status FROM book_copies WHERE id = ?",
                String.class,
                copyId);
    }
}