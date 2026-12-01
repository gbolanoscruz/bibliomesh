package com.bibliomesh.reports.internal;

import com.bibliomesh.reports.internal.MonthlyReportExcelBuilder.OverdueRow;
import com.bibliomesh.reports.internal.MonthlyReportExcelBuilder.RawLoanRow;
import com.bibliomesh.reports.internal.MonthlyReportExcelBuilder.SimpleRank;
import com.bibliomesh.reports.internal.MonthlyReportExcelBuilder.TrendRow;
import com.bibliomesh.reports.internal.MonthlyReportExcelBuilder.CatalogAudiovisualRow;
import com.bibliomesh.reports.internal.MonthlyReportExcelBuilder.CatalogBookRow;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MonthlyReportService {

    private static final ZoneId CR_ZONE = ZoneId.of("America/Costa_Rica");
    private static final Locale ES_CR = Locale.forLanguageTag("es-CR");
    private static final String XLSX_MIME =
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

    private final JdbcTemplate jdbcTemplate;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final String fromAddress;

    public MonthlyReportService(
            JdbcTemplate jdbcTemplate,
            ObjectProvider<JavaMailSender> mailSenderProvider,
            @Value("${app.reports.from-address:no-reply@bibliomesh.local}") String fromAddress) {
        this.jdbcTemplate = jdbcTemplate;
        this.mailSenderProvider = mailSenderProvider;
        this.fromAddress = fromAddress;
    }

    public record DispatchSummary(
            String reportMonth,
            int schoolsProcessed,
            int emailsSent
    ) {}

    private record SchoolInfo(Long id, String code, String name) {}

    @Transactional(readOnly = true)
    public DispatchSummary dispatchMonthlyReports(YearMonth targetMonth) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            throw new IllegalStateException(
                    "JavaMailSender no está configurado (revisa MAIL_USERNAME y MAIL_PASSWORD)");
        }

        YearMonth month = targetMonth != null
                ? targetMonth
                : YearMonth.now(CR_ZONE).minusMonths(1);

        LocalDate startDate = month.atDay(1);
        LocalDate endExclusive = month.plusMonths(1).atDay(1);
        String monthLabel = month.getMonth().getDisplayName(TextStyle.FULL, ES_CR) + " " + month.getYear();
        monthLabel = monthLabel.substring(0, 1).toUpperCase(ES_CR) + monthLabel.substring(1);

        List<SchoolInfo> schools = jdbcTemplate.query(
                "SELECT id, code, name FROM schools ORDER BY id ASC",
                (rs, rowNum) -> new SchoolInfo(rs.getLong("id"), rs.getString("code"), rs.getString("name")));

        int emailsSent = 0;
        for (SchoolInfo school : schools) {
            List<String> recipients = fetchRecipients(school.id());
            if (recipients.isEmpty()) {
                continue;
            }
            sendSchoolReport(mailSender, school, recipients, month, monthLabel, startDate, endExclusive);
            emailsSent += recipients.size();
        }

        return new DispatchSummary(month.toString(), schools.size(), emailsSent);
    }

    private void sendSchoolReport(
            JavaMailSender mailSender,
            SchoolInfo school,
            List<String> recipients,
            YearMonth month,
            String monthLabel,
            LocalDate startDate,
            LocalDate endExclusive) {

        long loansInMonth = queryLong(
                """
                SELECT COUNT(*) FROM loans
                WHERE school_id = ?
                  AND (loaned_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (loaned_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                """,
                school.id(), startDate, endExclusive);

        long newBooksInMonth = queryLong(
                """
                SELECT COUNT(*) FROM book_copies
                WHERE school_id = ?
                  AND (created_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (created_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                """,
                school.id(), startDate, endExclusive);

        long newAudiovisualsInMonth = queryLong(
                """
                SELECT COUNT(*) FROM audiovisual_resources
                WHERE school_id = ?
                  AND (created_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (created_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                """,
                school.id(), startDate, endExclusive);

        long damagedInMonth = queryLong(
                """
                SELECT COUNT(*) FROM book_copies
                WHERE school_id = ? AND status = 'DAMAGED'
                  AND (updated_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (updated_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                """,
                school.id(), startDate, endExclusive);

        long lostInMonth = queryLong(
                """
                SELECT COUNT(*) FROM book_copies
                WHERE school_id = ? AND status = 'LOST'
                  AND (updated_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (updated_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                """,
                school.id(), startDate, endExclusive);

        List<TrendRow> trends = fetchSixMonthTrend(school.id(), month);
        List<RawLoanRow> rawLoans = fetchRawLoansInMonth(school.id(), startDate, endExclusive);
        List<OverdueRow> overdue = fetchOverdue(school.id());
        List<SimpleRank> topBooks = fetchTopBooks(school.id(), startDate, endExclusive);
        List<SimpleRank> topPatrons = fetchTopPatrons(school.id(), startDate, endExclusive);
        Map<String, Long> conditionCounts = fetchConditionCounts(school.id());

        String html = buildHtml(
                school, monthLabel, loansInMonth, newBooksInMonth, newAudiovisualsInMonth,
                damagedInMonth, lostInMonth, trends, overdue, topBooks, topPatrons, conditionCounts);
        
        List<CatalogBookRow> catalogBooks = fetchCatalogBooks(school.id());
        List<CatalogAudiovisualRow> catalogAudiovisuals = fetchCatalogAudiovisuals(school.id());

        byte[] excelBytes = MonthlyReportExcelBuilder.buildWorkbook(
                school.name(), monthLabel, trends, rawLoans, overdue, topBooks, topPatrons,
                conditionCounts, newBooksInMonth, newAudiovisualsInMonth, damagedInMonth, lostInMonth,
                catalogBooks, catalogAudiovisuals);

        String subject = "📚 BiblioMesh · Informe Mensual (" + monthLabel + ") — " + school.name();
        String fileName = "informe-bibliomesh-" + school.code().toLowerCase(Locale.ROOT)
                + "-" + month + ".xlsx";

        sendHtmlEmailWithAttachment(mailSender, recipients, subject, html, fileName, excelBytes);
    }

    private List<TrendRow> fetchSixMonthTrend(Long schoolId, YearMonth targetMonth) {
        LocalDate rangeStart = targetMonth.minusMonths(5).atDay(1);
        LocalDate rangeEnd = targetMonth.atDay(1);

        return jdbcTemplate.query(
                """
                WITH months AS (
                    SELECT generate_series(?::date, ?::date, INTERVAL '1 month')::date AS m
                ),
                loan_m AS (
                    SELECT DATE_TRUNC('month', loaned_at AT TIME ZONE 'America/Costa_Rica')::date AS m, COUNT(*) AS cnt
                    FROM loans
                    WHERE school_id = ?
                    GROUP BY 1
                ),
                consult_m AS (
                    SELECT DATE_TRUNC('month', consulted_at AT TIME ZONE 'America/Costa_Rica')::date AS m, COUNT(*) AS cnt
                    FROM room_consultations
                    WHERE school_id = ?
                    GROUP BY 1
                ),
                copy_m AS (
                    SELECT DATE_TRUNC('month', created_at AT TIME ZONE 'America/Costa_Rica')::date AS m, COUNT(*) AS cnt
                    FROM book_copies
                    WHERE school_id = ?
                    GROUP BY 1
                )
                SELECT TO_CHAR(months.m, 'MM/YYYY') AS label,
                       COALESCE(loan_m.cnt, 0) AS loans,
                       COALESCE(consult_m.cnt, 0) AS consultations,
                       COALESCE(copy_m.cnt, 0) AS new_copies
                FROM months
                LEFT JOIN loan_m ON loan_m.m = months.m
                LEFT JOIN consult_m ON consult_m.m = months.m
                LEFT JOIN copy_m ON copy_m.m = months.m
                ORDER BY months.m ASC
                """,
                (rs, rowNum) -> new TrendRow(
                        rs.getString("label"),
                        rs.getLong("loans"),
                        rs.getLong("consultations"),
                        rs.getLong("new_copies")),
                rangeStart, rangeEnd, schoolId, schoolId, schoolId);
    }

    private List<RawLoanRow> fetchRawLoansInMonth(Long schoolId, LocalDate startDate, LocalDate endExclusive) {
        return jdbcTemplate.query(
                """
                SELECT l.loan_code,
                       TO_CHAR(l.loaned_at AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD') AS loaned_date,
                       l.due_date,
                       TO_CHAR(l.returned_at AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD') AS returned_date,
                       l.status,
                       COALESCE(bc.inscription_number, tr.asset_tag, 'N/A') AS item_code,
                       COALESCE(bt.title, tr.name, 'Recurso') AS item_title,
                       TRIM(CONCAT_WS(' ', p.first_name, p.first_surname, p.second_surname)) AS patron_name,
                       p.identification_number AS patron_id,
                       p.grade_section
                FROM loans l
                JOIN patrons p ON p.id = l.patron_id
                LEFT JOIN book_copies bc ON bc.id = l.copy_id
                LEFT JOIN bibliographic_titles bt ON bt.id = bc.title_id
                LEFT JOIN tech_resources tr ON tr.id = l.tech_resource_id
                WHERE l.school_id = ?
                  AND (l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                ORDER BY l.loaned_at ASC
                """,
                (rs, rowNum) -> new RawLoanRow(
                        rs.getString("loan_code"),
                        rs.getString("loaned_date"),
                        rs.getObject("due_date", LocalDate.class),
                        rs.getString("returned_date"),
                        rs.getString("status"),
                        rs.getString("item_code"),
                        rs.getString("item_title"),
                        rs.getString("patron_name"),
                        rs.getString("patron_id"),
                        rs.getString("grade_section")),
                schoolId, startDate, endExclusive);
    }

    private List<OverdueRow> fetchOverdue(Long schoolId) {
        return jdbcTemplate.query(
                """
                SELECT l.loan_code,
                       COALESCE(bc.inscription_number, tr.asset_tag, 'N/A') AS item_code,
                       COALESCE(bt.title, tr.name, 'Recurso') AS item_title,
                       TRIM(CONCAT_WS(' ', p.first_name, p.first_surname, p.second_surname)) AS patron_name,
                       p.identification_number AS patron_id,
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
                WHERE l.school_id = ?
                  AND l.status IN ('ACTIVE', 'OVERDUE')
                  AND l.due_date IS NOT NULL
                  AND l.due_date < CURRENT_DATE
                ORDER BY days_overdue DESC
                """,
                (rs, rowNum) -> new OverdueRow(
                        rs.getString("loan_code"),
                        rs.getString("item_code"),
                        rs.getString("item_title"),
                        rs.getString("patron_name"),
                        rs.getString("patron_id"),
                        rs.getString("grade_section"),
                        rs.getString("phone"),
                        rs.getString("email"),
                        rs.getObject("due_date", LocalDate.class),
                        rs.getLong("days_overdue")),
                schoolId);
    }

    private List<SimpleRank> fetchTopBooks(Long schoolId, LocalDate startDate, LocalDate endExclusive) {
        return jdbcTemplate.query(
                """
                SELECT bt.title, COALESCE(bt.author, '') AS author, COUNT(l.id) AS cnt
                FROM loans l
                JOIN book_copies bc ON bc.id = l.copy_id
                JOIN bibliographic_titles bt ON bt.id = bc.title_id
                WHERE l.school_id = ?
                  AND (l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                GROUP BY bt.id, bt.title, bt.author
                ORDER BY cnt DESC, bt.title ASC
                LIMIT 10
                """,
                (rs, rowNum) -> new SimpleRank(rs.getString("title"), rs.getString("author"), rs.getLong("cnt")),
                schoolId, startDate, endExclusive);
    }

    private List<SimpleRank> fetchTopPatrons(Long schoolId, LocalDate startDate, LocalDate endExclusive) {
        return jdbcTemplate.query(
                """
                SELECT TRIM(CONCAT_WS(' ', p.first_name, p.first_surname, p.second_surname)) AS full_name,
                       COALESCE(p.grade_section, '') AS section,
                       COUNT(l.id) AS cnt
                FROM loans l
                JOIN patrons p ON p.id = l.patron_id
                WHERE l.school_id = ?
                  AND (l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date >= ?
                  AND (l.loaned_at AT TIME ZONE 'America/Costa_Rica')::date < ?
                GROUP BY p.id, p.first_name, p.first_surname, p.second_surname, p.grade_section
                ORDER BY cnt DESC, full_name ASC
                LIMIT 10
                """,
                (rs, rowNum) -> new SimpleRank(rs.getString("full_name"), rs.getString("section"), rs.getLong("cnt")),
                schoolId, startDate, endExclusive);
    }

    private Map<String, Long> fetchConditionCounts(Long schoolId) {
        Map<String, Long> counts = new LinkedHashMap<>();
        counts.put("EXCELLENT", 0L);
        counts.put("GOOD", 0L);
        counts.put("FAIR", 0L);
        counts.put("POOR", 0L);

        jdbcTemplate.query(
                """
                SELECT COALESCE(physical_condition, 'GOOD') AS cond, COUNT(*) AS cnt
                FROM book_copies
                WHERE school_id = ?
                GROUP BY COALESCE(physical_condition, 'GOOD')
                """,
                rs -> {
                    counts.put(rs.getString("cond"), rs.getLong("cnt"));
                },
                schoolId);
        return counts;
    }

    private List<String> fetchRecipients(Long schoolId) {
        return jdbcTemplate.queryForList(
                """
                SELECT DISTINCT email
                FROM admin_users
                WHERE active = TRUE
                  AND email IS NOT NULL
                  AND (school_id = ? OR role = 'SUPER_ADMIN')
                """,
                String.class,
                schoolId);
    }

    private String buildHtml(
            SchoolInfo school,
            String monthLabel,
            long loansInMonth,
            long newBooksInMonth,
            long newAudiovisualsInMonth,
            long damagedInMonth,
            long lostInMonth,
            List<TrendRow> trends,
            List<OverdueRow> overdue,
            List<SimpleRank> topBooks,
            List<SimpleRank> topPatrons,
            Map<String, Long> conditionCounts) {

        StringBuilder sb = new StringBuilder();
        sb.append("<div style='font-family:Arial,sans-serif;max-width:700px;margin:0 auto;color:#1e293b;'>");
        sb.append("<h2 style='color:#059669;'>📚 Informe Mensual de Biblioteca — ").append(escape(school.name())).append("</h2>");
        sb.append("<p style='color:#475569;'>Período: <strong>").append(escape(monthLabel))
          .append("</strong> · <em>Se adjunta archivo Excel (.xlsx) con el detalle completo.</em></p>");

        sb.append("<h3>1. Resumen del Mes</h3><ul>");
        sb.append("<li><strong>Libros prestados en el mes:</strong> ").append(loansInMonth).append("</li>");
        sb.append("<li><strong>Nuevos ingresos:</strong> ").append(newBooksInMonth).append(" ejemplar(es) de libros y ")
          .append(newAudiovisualsInMonth).append(" recurso(s) audiovisual(es)/didáctico(s)</li>");
        sb.append("<li><strong>Cambios en el catálogo:</strong> ")
          .append(newBooksInMonth).append(" nuevos · ")
          .append(damagedInMonth).append(" dañados · ")
          .append(lostInMonth).append(" perdidos</li>");
        sb.append("</ul>");

        // Gráfica HTML de tendencia (últimos 6 meses)
        sb.append("<h3>2. Tendencia de los Últimos 6 Meses (Préstamos vs. Consultas en Sala)</h3>");
        appendTrendChartHtml(sb, trends);

        // Gráfica HTML de estado físico
        sb.append("<h3>3. Estado Físico de la Biblioteca</h3>");
        appendConditionChartHtml(sb, conditionCounts);

        sb.append("<h3>4. Avisos de Morosidad (").append(overdue.size()).append(")</h3>");
        if (overdue.isEmpty()) {
            sb.append("<p style='color:#059669;'>✅ No hay préstamos vencidos al corte de hoy.</p>");
        } else {
            sb.append("<ul>");
            for (OverdueRow row : overdue) {
                sb.append("<li><strong>").append(escape(row.itemTitle())).append("</strong> (#")
                  .append(escape(row.itemCode())).append(") — ")
                  .append(escape(row.patronName())).append(" · Venció: ").append(row.dueDate())
                  .append(" (<strong>").append(row.daysOverdue()).append(" días de atraso</strong>)</li>");
            }
            sb.append("</ul>");
        }

        appendRankSection(sb, "5. Top 10 Libros Más Solicitados", topBooks, "Sin préstamos registrados en el mes.");
        appendRankSection(sb, "6. Top 10 Lectores Más Activos", topPatrons, "Sin préstamos registrados en el mes.");

        sb.append("<hr style='border:none;border-top:1px solid #cbd5e1;margin:24px 0;'/>");
        sb.append("<p style='font-size:12px;color:#64748b;'>Enviado automáticamente por BiblioMesh.</p>");
        sb.append("</div>");
        return sb.toString();
    }

    private void appendTrendChartHtml(StringBuilder sb, List<TrendRow> trends) {
        long maxVal = 1;
        for (TrendRow t : trends) {
            maxVal = Math.max(maxVal, Math.max(t.loans(), t.consultations()));
        }
        sb.append("<p style='font-size:12px;color:#475569;margin:4px 0 10px 0;'>")
          .append("<span style='display:inline-block;width:10px;height:10px;background:#059669;margin-right:4px;'></span>Préstamos &nbsp;&nbsp;")
          .append("<span style='display:inline-block;width:10px;height:10px;background:#0284c7;margin-right:4px;'></span>Consultas en sala")
          .append("</p>");

        sb.append("<table role='presentation' width='100%' cellpadding='4' cellspacing='0' style='border-collapse:collapse;font-size:12px;'>");
        for (TrendRow t : trends) {
            int loanPct = (int) Math.round((t.loans() * 100.0) / maxVal);
            int consultPct = (int) Math.round((t.consultations() * 100.0) / maxVal);
            sb.append("<tr>")
              .append("<td width='72' style='font-weight:bold;color:#334155;vertical-align:middle;'>")
              .append(escape(t.monthLabel())).append("</td>")
              .append("<td style='padding:4px 0;'>")
              .append(barHtml(loanPct, "#059669", t.loans() + " prést."))
              .append("<div style='height:4px;'></div>")
              .append(barHtml(consultPct, "#0284c7", t.consultations() + " sala"))
              .append("</td></tr>");
        }
        sb.append("</table>");
    }

    private void appendConditionChartHtml(StringBuilder sb, Map<String, Long> counts) {
        long total = counts.values().stream().mapToLong(v -> v.longValue()).sum();
        long denom = Math.max(1, total);

        String[][] items = {
            {"Excelente", "EXCELLENT", "#059669"},
            {"Bueno", "GOOD", "#0284c7"},
            {"Regular", "FAIR", "#d97706"},
            {"Malo", "POOR", "#dc2626"}
        };

        sb.append("<table role='presentation' width='100%' cellpadding='4' cellspacing='0' style='border-collapse:collapse;font-size:12px;'>");
        for (String[] item : items) {
            long count = counts.getOrDefault(item[1], 0L);
            int pct = (int) Math.round((count * 100.0) / denom);
            sb.append("<tr>")
              .append("<td width='80' style='font-weight:bold;color:#334155;'>").append(item[0]).append("</td>")
              .append("<td>").append(barHtml(pct, item[2], count + " (" + pct + "%)")).append("</td>")
              .append("</tr>");
        }
        sb.append("</table>");
    }

    private String barHtml(int pct, String color, String label) {
        int safeWidth = pct > 0 ? Math.max(4, pct) : 0;
        return "<table role='presentation' width='100%' cellpadding='0' cellspacing='0' style='border-collapse:collapse;'>"
                + "<tr>"
                + "<td style='background:#f1f5f9;border-radius:4px;padding:0;' width='75%'>"
                + "<div style='width:" + safeWidth + "%;background:" + color + ";height:14px;border-radius:4px;'></div>"
                + "</td>"
                + "<td style='padding-left:8px;color:#334155;font-size:11px;white-space:nowrap;' width='25%'>"
                + escape(label)
                + "</td>"
                + "</tr></table>";
    }

    private void appendRankSection(StringBuilder sb, String title, List<SimpleRank> items, String emptyMsg) {
        sb.append("<h3>").append(title).append("</h3>");
        if (items.isEmpty()) {
            sb.append("<p style='color:#64748b;'>").append(emptyMsg).append("</p>");
            return;
        }
        sb.append("<ol>");
        for (SimpleRank r : items) {
            sb.append("<li><strong>").append(escape(r.label())).append("</strong>");
            if (r.detail() != null && !r.detail().isBlank()) {
                sb.append(" (").append(escape(r.detail())).append(")");
            }
            sb.append(" — ").append(r.count()).append(" préstamo(s)</li>");
        }
        sb.append("</ol>");
    }

    private long queryLong(String sql, Object... args) {
        Long val = jdbcTemplate.queryForObject(sql, Long.class, args);
        return val != null ? val : 0L;
    }

    private void sendHtmlEmailWithAttachment(
            JavaMailSender mailSender,
            List<String> recipients,
            String subject,
            String html,
            String attachmentName,
            byte[] excelBytes) {
        try {
            MimeMessage msg = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(msg, true, "UTF-8");
            helper.setFrom(fromAddress);
            helper.setTo(recipients.toArray(String[]::new));
            helper.setSubject(subject);
            helper.setText(html, true);
            helper.addAttachment(attachmentName, new ByteArrayResource(excelBytes), XLSX_MIME);
            mailSender.send(msg);
        } catch (MessagingException e) {
            throw new IllegalStateException("Error enviando informe mensual por correo", e);
        }
    }

    private static String escape(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private List<CatalogBookRow> fetchCatalogBooks(Long schoolId) {
        return jdbcTemplate.query(
                """
                SELECT bc.inscription_number,
                       bc.barcode,
                       bt.isbn,
                       bt.title,
                       bt.subtitle,
                       bt.author,
                       bt.publisher,
                       bt.publication_year,
                       bt.collection_prefix,
                       bt.dewey_code,
                       bt.cutter_code,
                       bt.is_recreational,
                       bt.is_recommended,
                       bc.status,
                       bc.physical_condition,
                       bc.in_library,
                       bc.shelf_location,
                       bc.acquisition_source,
                       bc.observations,
                       TO_CHAR(bc.created_at AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD') AS created_date
                FROM book_copies bc
                JOIN bibliographic_titles bt ON bt.id = bc.title_id
                WHERE bc.school_id = ?
                ORDER BY bc.inscription_number ASC
                """,
                (rs, rowNum) -> new CatalogBookRow(
                        rs.getString("inscription_number"),
                        rs.getString("barcode"),
                        rs.getString("isbn"),
                        rs.getString("title"),
                        rs.getString("subtitle"),
                        rs.getString("author"),
                        rs.getString("publisher"),
                        rs.getString("publication_year"),
                        rs.getString("collection_prefix"),
                        rs.getString("dewey_code"),
                        rs.getString("cutter_code"),
                        rs.getBoolean("is_recreational"),
                        rs.getBoolean("is_recommended"),
                        rs.getString("status"),
                        rs.getString("physical_condition"),
                        rs.getBoolean("in_library"),
                        rs.getString("shelf_location"),
                        rs.getString("acquisition_source"),
                        rs.getString("observations"),
                        rs.getString("created_date")),
                schoolId);
    }

    private List<CatalogAudiovisualRow> fetchCatalogAudiovisuals(Long schoolId) {
        return jdbcTemplate.query(
                """
                SELECT inscription_number,
                       item_type,
                       description,
                       author,
                       publisher,
                       country,
                       publication_year,
                       status,
                       observations,
                       TO_CHAR(created_at AT TIME ZONE 'America/Costa_Rica', 'YYYY-MM-DD') AS created_date
                FROM audiovisual_resources
                WHERE school_id = ?
                ORDER BY inscription_number ASC
                """,
                (rs, rowNum) -> new CatalogAudiovisualRow(
                        rs.getString("inscription_number"),
                        rs.getString("item_type"),
                        rs.getString("description"),
                        rs.getString("author"),
                        rs.getString("publisher"),
                        rs.getString("country"),
                        rs.getString("publication_year"),
                        rs.getString("status"),
                        rs.getString("observations"),
                        rs.getString("created_date")),
                schoolId);
    }
}