package com.bibliomesh.reports.internal;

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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class MonthlyReportService {

    private static final ZoneId CR_ZONE = ZoneId.of("America/Costa_Rica");
    private static final Locale ES_CR = Locale.forLanguageTag("es-CR");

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
    private record SimpleRank(String label, String detail, long count) {}
    private record OverdueRow(String itemTitle, String itemCode, String patronName, LocalDate dueDate, long daysOverdue) {}

    @Transactional(readOnly = true)
    public DispatchSummary dispatchMonthlyReports(YearMonth targetMonth) {
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            throw new IllegalStateException("JavaMailSender no está configurado (revisa MAIL_USERNAME y MAIL_PASSWORD)");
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
            String html = buildSchoolReportHtml(school, monthLabel, startDate, endExclusive);
            String subject = "📚 BiblioMesh · Informe Mensual (" + monthLabel + ") — " + school.name();
            sendHtmlEmail(mailSender, recipients, subject, html);
            emailsSent += recipients.size();
        }

        return new DispatchSummary(month.toString(), schools.size(), emailsSent);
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

    private String buildSchoolReportHtml(
            SchoolInfo school,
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

        List<OverdueRow> overdue = jdbcTemplate.query(
                """
                SELECT COALESCE(bt.title, tr.name, 'Recurso') AS item_title,
                       COALESCE(bc.inscription_number, tr.asset_tag, 'N/A') AS item_code,
                       TRIM(CONCAT_WS(' ', p.first_name, p.first_surname, p.second_surname)) AS patron_name,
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
                        rs.getString("item_title"),
                        rs.getString("item_code"),
                        rs.getString("patron_name"),
                        rs.getObject("due_date", LocalDate.class),
                        rs.getLong("days_overdue")),
                school.id());

        List<SimpleRank> topBooks = jdbcTemplate.query(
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
                school.id(), startDate, endExclusive);

        List<SimpleRank> topPatrons = jdbcTemplate.query(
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
                school.id(), startDate, endExclusive);

        Map<String, Long> conditionCounts = new LinkedHashMap<>();
        conditionCounts.put("EXCELLENT", 0L);
        conditionCounts.put("GOOD", 0L);
        conditionCounts.put("FAIR", 0L);
        conditionCounts.put("POOR", 0L);

        jdbcTemplate.query(
                """
                SELECT COALESCE(physical_condition, 'GOOD') AS cond, COUNT(*) AS cnt
                FROM book_copies
                WHERE school_id = ?
                GROUP BY COALESCE(physical_condition, 'GOOD')
                """,
                rs -> {
                    conditionCounts.put(rs.getString("cond"), rs.getLong("cnt"));
                },
                school.id());

        StringBuilder sb = new StringBuilder();
        sb.append("<div style='font-family:Arial,sans-serif;max-width:680px;margin:0 auto;color:#1e293b;'>");
        sb.append("<h2 style='color:#059669;'>📚 Informe Mensual de Biblioteca — ").append(escape(school.name())).append("</h2>");
        sb.append("<p style='color:#475569;'>Período: <strong>").append(escape(monthLabel)).append("</strong></p>");

        sb.append("<h3>1. Resumen del Mes</h3><ul>");
        sb.append("<li><strong>Libros prestados en el mes:</strong> ").append(loansInMonth).append("</li>");
        sb.append("<li><strong>Nuevos ingresos:</strong> ").append(newBooksInMonth).append(" ejemplar(es) de libros y ")
          .append(newAudiovisualsInMonth).append(" recurso(s) audiovisual(es)/didáctico(s)</li>");
        sb.append("<li><strong>Cambios en el catálogo:</strong> ")
          .append(newBooksInMonth).append(" nuevos · ")
          .append(damagedInMonth).append(" dañados · ")
          .append(lostInMonth).append(" perdidos</li>");
        sb.append("</ul>");

        sb.append("<h3>2. Estado Físico de la Biblioteca</h3><ul>");
        sb.append("<li>Excelente: <strong>").append(conditionCounts.get("EXCELLENT")).append("</strong></li>");
        sb.append("<li>Bueno: <strong>").append(conditionCounts.get("GOOD")).append("</strong></li>");
        sb.append("<li>Regular: <strong>").append(conditionCounts.get("FAIR")).append("</strong></li>");
        sb.append("<li>Malo: <strong>").append(conditionCounts.get("POOR")).append("</strong></li>");
        sb.append("</ul>");

        sb.append("<h3>3. Avisos de Morosidad (").append(overdue.size()).append(")</h3>");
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

        appendRankSection(sb, "4. Top 10 Libros Más Solicitados", topBooks, "Sin préstamos registrados en el mes.");
        appendRankSection(sb, "5. Top 10 Lectores Más Activos", topPatrons, "Sin préstamos registrados en el mes.");

        sb.append("<hr style='border:none;border-top:1px solid #cbd5e1;margin:24px 0;'/>");
        sb.append("<p style='font-size:12px;color:#64748b;'>Enviado automáticamente por BiblioMesh.</p>");
        sb.append("</div>");
        return sb.toString();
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

    private void sendHtmlEmail(JavaMailSender mailSender, List<String> recipients, String subject, String html) {
        try {
            MimeMessage msg = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(msg, "UTF-8");
            helper.setFrom(fromAddress);
            helper.setTo(recipients.toArray(String[]::new));
            helper.setSubject(subject);
            helper.setText(html, true);
            mailSender.send(msg);
        } catch (MessagingException e) {
            throw new IllegalStateException("Error enviando informe mensual por correo", e);
        }
    }

    private static String escape(String s) {
        if (s == null) return "";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}