package com.bibliomesh.reports.internal;

import com.bibliomesh.auth.AuthPrincipal;
import com.bibliomesh.reports.ReportDtos.OverdueLoanEntry;
import com.bibliomesh.reports.ReportDtos.PeriodPoint;
import com.bibliomesh.reports.ReportDtos.ReportPeriod;
import com.bibliomesh.reports.ReportDtos.ReportsOverviewResponse;
import com.bibliomesh.reports.ReportDtos.TopBookEntry;
import com.bibliomesh.reports.ReportDtos.TopPatronEntry;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class ReportsService {

    private final JdbcTemplate jdbcTemplate;

    public ReportsService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public ReportsOverviewResponse getOverview(
            ReportPeriod period,
            String schoolCode,
            AuthPrincipal principal) {
        Long schoolId = resolveTargetSchoolId(schoolCode, principal);

        List<PeriodPoint> series = fetchLoansByPeriod(period, schoolId);
        long totalInPeriod = series.stream().mapToLong(p -> p.loanCount()).sum();
        List<TopBookEntry> topBooks = fetchTopBooks(schoolId);
        List<TopPatronEntry> topPatrons = fetchTopPatrons(schoolId);
        List<OverdueLoanEntry> overdue = fetchOverdueLoans(schoolId);

        return new ReportsOverviewResponse(
                period.name(),
                totalInPeriod,
                overdue.size(),
                series,
                topBooks,
                topPatrons,
                overdue);
    }

    private Long resolveTargetSchoolId(String schoolCode, AuthPrincipal principal) {
        if (principal != null && !principal.isSuperAdmin()) {
            if (principal.schoolId() == null) {
                throw new ResponseStatusException(
                        HttpStatus.FORBIDDEN, "Tu cuenta no tiene una biblioteca asignada");
            }
            return principal.schoolId();
        }
        if (schoolCode == null || schoolCode.isBlank()) {
            return null;
        }
        return jdbcTemplate.query(
                "SELECT id FROM schools WHERE UPPER(code) = UPPER(?)",
                rs -> rs.next() ? rs.getObject("id", Long.class) : null,
                schoolCode.trim());
    }

    private List<PeriodPoint> fetchLoansByPeriod(ReportPeriod period, Long schoolId) {
        String schoolFilter = schoolId != null ? " AND l.school_id = ? " : "";
        String sql = switch (period) {
            case DAY -> """
                    WITH buckets AS (
                        SELECT generate_series(
                            CURRENT_DATE - INTERVAL '29 days',
                            CURRENT_DATE,
                            INTERVAL '1 day'
                        )::date AS bucket_date
                    )
                    SELECT TO_CHAR(b.bucket_date, 'DD/MM') AS label, COUNT(l.id) AS loan_count
                    FROM buckets b
                    LEFT JOIN loans l
                        ON DATE(l.loaned_at AT TIME ZONE 'America/Costa_Rica') = b.bucket_date
                    """ + schoolFilter + """
                    GROUP BY b.bucket_date
                    ORDER BY b.bucket_date ASC
                    """;
            case WEEK -> """
                    WITH buckets AS (
                        SELECT generate_series(
                            DATE_TRUNC('week', CURRENT_DATE) - INTERVAL '11 weeks',
                            DATE_TRUNC('week', CURRENT_DATE),
                            INTERVAL '1 week'
                        )::date AS bucket_date
                    )
                    SELECT TO_CHAR(b.bucket_date, 'DD/MM') AS label, COUNT(l.id) AS loan_count
                    FROM buckets b
                    LEFT JOIN loans l
                        ON DATE_TRUNC('week', l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date = b.bucket_date
                    """ + schoolFilter + """
                    GROUP BY b.bucket_date
                    ORDER BY b.bucket_date ASC
                    """;
            case MONTH -> """
                    WITH buckets AS (
                        SELECT generate_series(
                            DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '11 months',
                            DATE_TRUNC('month', CURRENT_DATE),
                            INTERVAL '1 month'
                        )::date AS bucket_date
                    )
                    SELECT TO_CHAR(b.bucket_date, 'MM/YY') AS label, COUNT(l.id) AS loan_count
                    FROM buckets b
                    LEFT JOIN loans l
                        ON DATE_TRUNC('month', l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date = b.bucket_date
                    """ + schoolFilter + """
                    GROUP BY b.bucket_date
                    ORDER BY b.bucket_date ASC
                    """;
            case YEAR -> """
                    WITH buckets AS (
                        SELECT generate_series(
                            DATE_TRUNC('year', CURRENT_DATE) - INTERVAL '4 years',
                            DATE_TRUNC('year', CURRENT_DATE),
                            INTERVAL '1 year'
                        )::date AS bucket_date
                    )
                    SELECT TO_CHAR(b.bucket_date, 'YYYY') AS label, COUNT(l.id) AS loan_count
                    FROM buckets b
                    LEFT JOIN loans l
                        ON DATE_TRUNC('year', l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date = b.bucket_date
                    """ + schoolFilter + """
                    GROUP BY b.bucket_date
                    ORDER BY b.bucket_date ASC
                    """;
        };

        Object[] params = schoolId != null ? new Object[] {schoolId} : new Object[0];
        return jdbcTemplate.query(
                sql,
                (rs, rowNum) -> new PeriodPoint(rs.getString("label"), rs.getLong("loan_count")),
                params);
    }

    private List<TopBookEntry> fetchTopBooks(Long schoolId) {
        String loanFilter = schoolId != null ? " AND l.school_id = ? " : "";
        String consultFilter = schoolId != null ? " AND rc.school_id = ? " : "";

        String sql = """
                WITH loan_counts AS (
                    SELECT bc.title_id, COUNT(l.id) AS cnt
                    FROM loans l
                    JOIN book_copies bc ON bc.id = l.copy_id
                    WHERE l.copy_id IS NOT NULL
                """ + loanFilter + """
                    GROUP BY bc.title_id
                ),
                consult_counts AS (
                    SELECT bc.title_id, COUNT(rc.id) AS cnt
                    FROM room_consultations rc
                    JOIN book_copies bc ON bc.id = rc.copy_id
                    WHERE 1=1
                """ + consultFilter + """
                    GROUP BY bc.title_id
                )
                SELECT
                    bt.id AS title_id,
                    bt.title,
                    bt.author,
                    COALESCE(lc.cnt, 0) AS loan_count,
                    COALESCE(cc.cnt, 0) AS consultation_count,
                    (COALESCE(lc.cnt, 0) + COALESCE(cc.cnt, 0)) AS total_requests
                FROM bibliographic_titles bt
                LEFT JOIN loan_counts lc ON lc.title_id = bt.id
                LEFT JOIN consult_counts cc ON cc.title_id = bt.id
                WHERE COALESCE(lc.cnt, 0) + COALESCE(cc.cnt, 0) > 0
                ORDER BY total_requests DESC, loan_count DESC, bt.title ASC
                LIMIT 10
                """;

        List<Object> params = new ArrayList<>();
        if (schoolId != null) {
            params.add(schoolId);
            params.add(schoolId);
        }

        return jdbcTemplate.query(
                sql,
                (rs, rowNum) -> new TopBookEntry(
                        rs.getLong("title_id"),
                        rs.getString("title"),
                        rs.getString("author"),
                        rs.getLong("loan_count"),
                        rs.getLong("consultation_count"),
                        rs.getLong("total_requests")),
                params.toArray());
    }

    private List<TopPatronEntry> fetchTopPatrons(Long schoolId) {
        String schoolFilter = schoolId != null ? " AND l.school_id = ? " : "";
        String sql = """
                SELECT
                    p.id AS patron_id,
                    p.identification_number,
                    TRIM(CONCAT_WS(' ', p.first_name, p.first_surname, p.second_surname)) AS full_name,
                    p.grade_section,
                    p.patron_type,
                    COUNT(l.id) AS loan_count
                FROM loans l
                JOIN patrons p ON p.id = l.patron_id
                WHERE 1=1
                """ + schoolFilter + """
                GROUP BY p.id, p.identification_number, p.first_name, p.first_surname,
                         p.second_surname, p.grade_section, p.patron_type
                ORDER BY loan_count DESC, full_name ASC
                LIMIT 10
                """;

        Object[] params = schoolId != null ? new Object[] {schoolId} : new Object[0];
        return jdbcTemplate.query(
                sql,
                (rs, rowNum) -> new TopPatronEntry(
                        rs.getLong("patron_id"),
                        rs.getString("identification_number"),
                        rs.getString("full_name"),
                        rs.getString("grade_section"),
                        rs.getString("patron_type"),
                        rs.getLong("loan_count")),
                params);
    }

    private List<OverdueLoanEntry> fetchOverdueLoans(Long schoolId) {
        String schoolFilter = schoolId != null ? " AND l.school_id = ? " : "";
        String sql = """
                SELECT
                    l.id AS loan_id,
                    l.loan_code,
                    COALESCE(bc.inscription_number, tr.asset_tag, 'N/A') AS item_code,
                    COALESCE(bt.title, tr.name, 'Recurso') AS item_title,
                    TRIM(CONCAT_WS(' ', p.first_name, p.first_surname, p.second_surname)) AS patron_name,
                    p.identification_number AS patron_identification,
                    p.grade_section,
                    p.phone,
                    p.email,
                    l.due_date,
                    (CURRENT_DATE - l.due_date) AS days_overdue
                FROM loans l
                JOIN patrons p ON p.id = l.patron_id
                LEFT JOIN book_copies bc ON bc.id = l.copy_id
                LEFT JOIN bibliographic_titles bt ON bt.id = bc.title_id
                LEFT JOIN tech_resources tr ON tr.id = l.tech_resource_id
                WHERE l.status IN ('ACTIVE', 'OVERDUE')
                  AND l.due_date IS NOT NULL
                  AND l.due_date < CURRENT_DATE
                """ + schoolFilter + """
                ORDER BY days_overdue DESC, l.due_date ASC
                """;

        Object[] params = schoolId != null ? new Object[] {schoolId} : new Object[0];
        return jdbcTemplate.query(
                sql,
                (rs, rowNum) -> new OverdueLoanEntry(
                        rs.getLong("loan_id"),
                        rs.getString("loan_code"),
                        rs.getString("item_code"),
                        rs.getString("item_title"),
                        rs.getString("patron_name"),
                        rs.getString("patron_identification"),
                        rs.getString("grade_section"),
                        rs.getString("phone"),
                        rs.getString("email"),
                        rs.getObject("due_date", LocalDate.class),
                        rs.getLong("days_overdue")),
                params);
    }
}