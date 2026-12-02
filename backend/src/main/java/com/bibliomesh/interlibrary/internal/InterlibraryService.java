package com.bibliomesh.interlibrary.internal;

import com.bibliomesh.auth.AuthPrincipal;
import com.bibliomesh.interlibrary.InterlibraryDtos.ApproveIllRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.CreateIllRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.IllLoanResponse;
import com.bibliomesh.interlibrary.InterlibraryDtos.IllStatus;
import com.bibliomesh.interlibrary.InterlibraryDtos.PartnerAvailabilityItem;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.time.ZoneId;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class InterlibraryService {

    private static final String DIRECTION_INCOMING = "INCOMING";
    private static final String DIRECTION_OUTGOING = "OUTGOING";
    private static final ZoneId APP_ZONE = ZoneId.of("America/Costa_Rica");
    private final JdbcTemplate jdbcTemplate;

    public InterlibraryService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public List<PartnerAvailabilityItem> searchPartnerAvailability(
            String query,
            AuthPrincipal principal,
            Long explicitSchoolId) {
        String cleanQuery = query != null ? query.trim() : "";
        if (cleanQuery.length() < 2) {
            return List.of();
        }
        Long excludeSchoolId = principal.isSuperAdmin() ? explicitSchoolId : principal.schoolId();
        String likePattern = "%" + cleanQuery + "%";

        return jdbcTemplate.query(
                """
                SELECT s.id AS lending_school_id,
                       s.code AS lending_school_code,
                       s.name AS lending_school_name,
                       bt.id AS title_id,
                       bt.isbn,
                       bt.title,
                       bt.author,
                       bt.publisher,
                       bt.publication_year,
                       bt.dewey_code,
                       bt.cover_url,
                       COUNT(bc.id) FILTER (WHERE bc.status = 'AVAILABLE' AND bc.in_library = TRUE) AS available_copies,
                       COUNT(bc.id) AS total_copies
                FROM bibliographic_titles bt
                JOIN book_copies bc ON bc.title_id = bt.id
                JOIN schools s ON s.id = bc.school_id AND s.active = TRUE
                WHERE (?::bigint IS NULL OR s.id <> ?::bigint)
                  AND (
                      unaccent(LOWER(bt.title)) LIKE unaccent(LOWER(?))
                      OR unaccent(LOWER(COALESCE(bt.author, ''))) LIKE unaccent(LOWER(?))
                      OR LOWER(COALESCE(bt.isbn, '')) LIKE LOWER(?)
                  )
                GROUP BY s.id, s.code, s.name, bt.id, bt.isbn, bt.title, bt.author,
                         bt.publisher, bt.publication_year, bt.dewey_code, bt.cover_url
                HAVING COUNT(bc.id) FILTER (WHERE bc.status = 'AVAILABLE' AND bc.in_library = TRUE) > 0
                ORDER BY available_copies DESC, bt.title ASC
                LIMIT 50
                """,
                (rs, rowNum) -> new PartnerAvailabilityItem(
                        rs.getLong("lending_school_id"),
                        rs.getString("lending_school_code"),
                        rs.getString("lending_school_name"),
                        rs.getLong("title_id"),
                        rs.getString("isbn"),
                        rs.getString("title"),
                        rs.getString("author"),
                        rs.getString("publisher"),
                        rs.getString("publication_year"),
                        rs.getString("dewey_code"),
                        rs.getString("cover_url"),
                        rs.getLong("available_copies"),
                        rs.getLong("total_copies")),
                excludeSchoolId, excludeSchoolId, likePattern, likePattern, likePattern);
    }

    @Transactional
    public IllLoanResponse createRequest(CreateIllRequest req, AuthPrincipal principal) {
        Long requestingSchoolId;
        if (principal.isSuperAdmin()) {
            requestingSchoolId = req.requestingSchoolId() != null
                    ? req.requestingSchoolId()
                    : principal.schoolId();
        } else {
            requestingSchoolId = principal.schoolId();
        }

        if (requestingSchoolId == null) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Se requiere identificar la biblioteca solicitante");
        }
        if (requestingSchoolId.equals(req.lendingSchoolId())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "No puedes solicitar un préstamo interbibliotecario a tu misma escuela");
        }

        Long available = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*)
                FROM book_copies
                WHERE title_id = ? AND school_id = ?
                  AND status = 'AVAILABLE' AND in_library = TRUE
                """,
                Long.class,
                req.titleId(), req.lendingSchoolId());

        if (available == null || available == 0L) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "La biblioteca socia no tiene ejemplares disponibles de este título");
        }

        String requestCode = "ILL-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        LocalDate dueDate = req.desiredDueDate() != null
        ? req.desiredDueDate()
        : LocalDate.now(APP_ZONE).plusDays(15);

        Long id = jdbcTemplate.queryForObject(
                """
                INSERT INTO interlibrary_loans (
                    request_code, requesting_school_id, lending_school_id,
                    title_id, status, requested_by_email, due_date, request_notes
                )
                VALUES (?, ?, ?, ?, 'REQUESTED', ?, ?, ?)
                RETURNING id
                """,
                Long.class,
                requestCode, requestingSchoolId, req.lendingSchoolId(),
                req.titleId(), principal.email(), dueDate, trimOrNull(req.notes()));

        return getById(id, principal);
    }

    @Transactional(readOnly = true)
    public List<IllLoanResponse> listLoans(AuthPrincipal principal, String directionFilter) {
        String filter = directionFilter != null ? directionFilter.trim().toUpperCase() : "ALL";
        Long schoolId = principal.isSuperAdmin() ? null : principal.schoolId();

        StringBuilder sql = new StringBuilder(BASE_SELECT);
        if (schoolId != null) {
            if (DIRECTION_INCOMING.equals(filter)) {
                sql.append(" WHERE il.lending_school_id = ? ");
            } else if (DIRECTION_OUTGOING.equals(filter)) {
                sql.append(" WHERE il.requesting_school_id = ? ");
            } else {
                sql.append(" WHERE (il.requesting_school_id = ? OR il.lending_school_id = ?) ");
            }
        }
        sql.append(" ORDER BY il.requested_at DESC LIMIT 200 ");

        if (schoolId == null) {
            return jdbcTemplate.query(sql.toString(), (rs, rowNum) -> mapRow(rs, principal));
        }
        if (DIRECTION_INCOMING.equals(filter) || DIRECTION_OUTGOING.equals(filter)) {
            return jdbcTemplate.query(sql.toString(), (rs, rowNum) -> mapRow(rs, principal), schoolId);
        }
        return jdbcTemplate.query(sql.toString(), (rs, rowNum) -> mapRow(rs, principal), schoolId, schoolId);
    }

    @Transactional
    public IllLoanResponse approve(Long id, ApproveIllRequest req, AuthPrincipal principal) {
        IllLoanResponse current = getById(id, principal);
        requireLendingSchool(current, principal);
        requireStatus(current, IllStatus.REQUESTED);

        Long selectedCopyId = req != null && req.copyId() != null
                ? validateSpecificCopy(req.copyId(), current.titleId(), current.lendingSchoolId())
                : pickFirstAvailableCopy(current.titleId(), current.lendingSchoolId());

        LocalDate dueDate = (req != null && req.dueDate() != null) ? req.dueDate() : current.dueDate();
        String notes = req != null ? trimOrNull(req.notes()) : null;

        jdbcTemplate.update(
                """
                UPDATE interlibrary_loans
                SET status = 'APPROVED',
                    copy_id = ?,
                    approved_by_email = ?,
                    due_date = ?,
                    response_notes = COALESCE(?, response_notes),
                    approved_at = NOW(),
                    updated_at = NOW()
                WHERE id = ?
                """,
                selectedCopyId, principal.email(), dueDate, notes, id);

        return getById(id, principal);
    }

    @Transactional
    public IllLoanResponse dispatch(Long id, String notes, AuthPrincipal principal) {
        IllLoanResponse current = getById(id, principal);
        requireLendingSchool(current, principal);
        requireStatus(current, IllStatus.APPROVED);

        if (current.copyId() == null) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "La solicitud no tiene un ejemplar asignado");
        }

        int updatedCopy = jdbcTemplate.update(
                """
                UPDATE book_copies
                SET status = 'LOANED_INTERLIBRARY', updated_at = NOW()
                WHERE id = ? AND school_id = ? AND status = 'AVAILABLE'
                """,
                current.copyId(), current.lendingSchoolId());

        if (updatedCopy == 0) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "El ejemplar asignado ya no está disponible para despacho");
        }

        jdbcTemplate.update(
                """
                UPDATE interlibrary_loans
                SET status = 'LOANED_INTERLIBRARY',
                    response_notes = COALESCE(?, response_notes),
                    dispatched_at = NOW(),
                    updated_at = NOW()
                WHERE id = ?
                """,
                trimOrNull(notes), id);

        return getById(id, principal);
    }

    @Transactional
    public IllLoanResponse markReceived(Long id, String notes, AuthPrincipal principal) {
        IllLoanResponse current = getById(id, principal);
        requireRequestingSchool(current, principal);
        requireStatus(current, IllStatus.LOANED_INTERLIBRARY);

        jdbcTemplate.update(
                """
                UPDATE interlibrary_loans
                SET status = 'RECEIVED',
                    request_notes = COALESCE(?, request_notes),
                    received_at = NOW(),
                    updated_at = NOW()
                WHERE id = ?
                """,
                trimOrNull(notes), id);

        return getById(id, principal);
    }

    @Transactional
    public IllLoanResponse markReturnedToOrigin(Long id, String notes, AuthPrincipal principal) {
        IllLoanResponse current = getById(id, principal);
        requireRequestingSchool(current, principal);
        requireStatus(current, IllStatus.RECEIVED);

        jdbcTemplate.update(
                """
                UPDATE interlibrary_loans
                SET status = 'RETURNED_TO_ORIGIN',
                    request_notes = COALESCE(?, request_notes),
                    returned_at = NOW(),
                    updated_at = NOW()
                WHERE id = ?
                """,
                trimOrNull(notes), id);

        return getById(id, principal);
    }

    @Transactional
    public IllLoanResponse complete(Long id, String notes, AuthPrincipal principal) {
        IllLoanResponse current = getById(id, principal);
        requireLendingSchool(current, principal);
        requireStatus(current, IllStatus.RETURNED_TO_ORIGIN);

        if (current.copyId() != null) {
            jdbcTemplate.update(
                    """
                    UPDATE book_copies
                    SET status = 'AVAILABLE', updated_at = NOW()
                    WHERE id = ? AND school_id = ? AND status = 'LOANED_INTERLIBRARY'
                    """,
                    current.copyId(), current.lendingSchoolId());
        }

        jdbcTemplate.update(
                """
                UPDATE interlibrary_loans
                SET status = 'COMPLETED',
                    response_notes = COALESCE(?, response_notes),
                    completed_at = NOW(),
                    updated_at = NOW()
                WHERE id = ?
                """,
                trimOrNull(notes), id);

        return getById(id, principal);
    }

    @Transactional
    public IllLoanResponse reject(Long id, String notes, AuthPrincipal principal) {
        IllLoanResponse current = getById(id, principal);
        requireLendingSchool(current, principal);
        if (current.status() != IllStatus.REQUESTED && current.status() != IllStatus.APPROVED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Solo se pueden rechazar solicitudes antes del despacho");
        }

        jdbcTemplate.update(
                """
                UPDATE interlibrary_loans
                SET status = 'REJECTED',
                    response_notes = COALESCE(?, response_notes),
                    updated_at = NOW()
                WHERE id = ?
                """,
                trimOrNull(notes), id);

        return getById(id, principal);
    }

    @Transactional
    public IllLoanResponse cancel(Long id, String notes, AuthPrincipal principal) {
        IllLoanResponse current = getById(id, principal);
        requireRequestingSchool(current, principal);
        if (current.status() != IllStatus.REQUESTED && current.status() != IllStatus.APPROVED) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Solo se pueden cancelar solicitudes antes del despacho");
        }

        jdbcTemplate.update(
                """
                UPDATE interlibrary_loans
                SET status = 'CANCELLED',
                    request_notes = COALESCE(?, request_notes),
                    updated_at = NOW()
                WHERE id = ?
                """,
                trimOrNull(notes), id);

        return getById(id, principal);
    }

    private IllLoanResponse getById(Long id, AuthPrincipal principal) {
        List<IllLoanResponse> list = jdbcTemplate.query(
                BASE_SELECT + " WHERE il.id = ? ",
                (rs, rowNum) -> mapRow(rs, principal),
                id);
        if (list.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Solicitud interbibliotecaria no encontrada");
        }
        IllLoanResponse loan = list.getFirst();
        if (!principal.isSuperAdmin()
                && !principal.canManageSchool(loan.requestingSchoolId())
                && !principal.canManageSchool(loan.lendingSchoolId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes acceso a esta solicitud");
        }
        return loan;
    }

    private Long pickFirstAvailableCopy(Long titleId, Long lendingSchoolId) {
        List<Long> ids = jdbcTemplate.queryForList(
                """
                SELECT id FROM book_copies
                WHERE title_id = ? AND school_id = ?
                  AND status = 'AVAILABLE' AND in_library = TRUE
                ORDER BY inscription_number ASC
                LIMIT 1
                """,
                Long.class,
                titleId, lendingSchoolId);
        if (ids.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No hay ejemplares disponibles para asignar");
        }
        return ids.getFirst();
    }

    private Long validateSpecificCopy(Long copyId, Long titleId, Long lendingSchoolId) {
        Long count = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM book_copies
                WHERE id = ? AND title_id = ? AND school_id = ?
                  AND status = 'AVAILABLE' AND in_library = TRUE
                """,
                Long.class,
                copyId, titleId, lendingSchoolId);
        if (count == null || count == 0L) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "El ejemplar indicado no pertenece al título o no está disponible");
        }
        return copyId;
    }

    private void requireLendingSchool(IllLoanResponse loan, AuthPrincipal principal) {
        if (!principal.isSuperAdmin() && !principal.canManageSchool(loan.lendingSchoolId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Solo la biblioteca dueña del ejemplar puede realizar esta acción");
        }
    }

    private void requireRequestingSchool(IllLoanResponse loan, AuthPrincipal principal) {
        if (!principal.isSuperAdmin() && !principal.canManageSchool(loan.requestingSchoolId())) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Solo la biblioteca solicitante puede realizar esta acción");
        }
    }

    private void requireStatus(IllLoanResponse loan, IllStatus expected) {
        if (loan.status() != expected) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Transición inválida: se esperaba estado " + expected + " y está en " + loan.status());
        }
    }

    private static final String BASE_SELECT =
            """
            SELECT il.id, il.request_code,
                   il.requesting_school_id, rs.code AS req_code, rs.name AS req_name,
                   il.lending_school_id, ls.code AS lend_code, ls.name AS lend_name,
                   il.title_id, bt.title, bt.author, bt.isbn,
                   il.copy_id, bc.inscription_number,
                   il.status, il.requested_by_email, il.approved_by_email,
                   il.due_date, il.request_notes, il.response_notes,
                   il.requested_at, il.approved_at, il.dispatched_at,
                   il.received_at, il.returned_at, il.completed_at
            FROM interlibrary_loans il
            JOIN schools rs ON rs.id = il.requesting_school_id
            JOIN schools ls ON ls.id = il.lending_school_id
            JOIN bibliographic_titles bt ON bt.id = il.title_id
            LEFT JOIN book_copies bc ON bc.id = il.copy_id
            """;

    private IllLoanResponse mapRow(java.sql.ResultSet rs, AuthPrincipal principal) throws java.sql.SQLException {
        Long reqSchoolId = rs.getLong("requesting_school_id");
        Long lendSchoolId = rs.getLong("lending_school_id");
        String direction;
        if (principal.isSuperAdmin()) {
            direction = "ADMIN";
        } else if (reqSchoolId.equals(principal.schoolId())) {
            direction = DIRECTION_OUTGOING;
        } else {
            direction = DIRECTION_INCOMING;
        }
        return new IllLoanResponse(
                rs.getLong("id"),
                rs.getString("request_code"),
                direction,
                reqSchoolId,
                rs.getString("req_code"),
                rs.getString("req_name"),
                lendSchoolId,
                rs.getString("lend_code"),
                rs.getString("lend_name"),
                rs.getLong("title_id"),
                rs.getString("title"),
                rs.getString("author"),
                rs.getString("isbn"),
                rs.getObject("copy_id", Long.class),
                rs.getString("inscription_number"),
                IllStatus.valueOf(rs.getString("status")),
                rs.getString("requested_by_email"),
                rs.getString("approved_by_email"),
                rs.getObject("due_date", LocalDate.class),
                rs.getString("request_notes"),
                rs.getString("response_notes"),
                rs.getObject("requested_at", OffsetDateTime.class),
                rs.getObject("approved_at", OffsetDateTime.class),
                rs.getObject("dispatched_at", OffsetDateTime.class),
                rs.getObject("received_at", OffsetDateTime.class),
                rs.getObject("returned_at", OffsetDateTime.class),
                rs.getObject("completed_at", OffsetDateTime.class));
    }

    private static String trimOrNull(String value) {
        if (value == null) return null;
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }
}