package com.bibliomesh.reports.internal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;

final class MonthlyReportExcelBuilder {

    private MonthlyReportExcelBuilder() {}

    record TrendRow(String monthLabel, long loans, long consultations, long newCopies) {}

    record RawLoanRow(
            String loanCode,
            String loanedDate,
            LocalDate dueDate,
            String returnedDate,
            String status,
            String itemCode,
            String itemTitle,
            String patronName,
            String patronId,
            String gradeSection
    ) {}

    record OverdueRow(
            String loanCode,
            String itemCode,
            String itemTitle,
            String patronName,
            String patronId,
            String gradeSection,
            String phone,
            String email,
            LocalDate dueDate,
            long daysOverdue
    ) {}

    record SimpleRank(String label, String detail, long count) {}

    static byte[] buildWorkbook(
            String schoolName,
            String monthLabel,
            List<TrendRow> trends,
            List<RawLoanRow> rawLoans,
            List<OverdueRow> overdue,
            List<SimpleRank> topBooks,
            List<SimpleRank> topPatrons,
            Map<String, Long> conditionCounts,
            long newBooks,
            long newAudiovisuals,
            long damaged,
            long lost) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (Workbook wb = new Workbook(out, "BiblioMesh", "1.0")) {
            writeTrendsSheet(wb, schoolName, monthLabel, trends);
            writeLoansSheet(wb, rawLoans);
            writeOverdueSheet(wb, overdue);
            writeTop10Sheet(wb, topBooks, topPatrons);
            writeCatalogStatusSheet(wb, conditionCounts, newBooks, newAudiovisuals, damaged, lost);
        } catch (IOException e) {
            throw new IllegalStateException("Error generando archivo Excel del informe mensual", e);
        }
        return out.toByteArray();
    }

    private static void writeTrendsSheet(
            Workbook wb, String schoolName, String monthLabel, List<TrendRow> trends) {
        Worksheet ws = wb.newWorksheet("Tendencia 6 Meses");
        ws.value(0, 0, "Biblioteca:");
        ws.value(0, 1, safe(schoolName));
        ws.value(1, 0, "Mes de corte:");
        ws.value(1, 1, safe(monthLabel));

        String[] headers = {"Mes", "Préstamos", "Consultas en Sala", "Nuevos Ejemplares"};
        writeHeaderRow(ws, 3, headers);

        int row = 4;
        for (TrendRow t : trends) {
            ws.value(row, 0, t.monthLabel());
            ws.value(row, 1, t.loans());
            ws.value(row, 2, t.consultations());
            ws.value(row, 3, t.newCopies());
            row++;
        }
        ws.width(0, 16);
        ws.width(1, 14);
        ws.width(2, 20);
        ws.width(3, 20);
    }

    private static void writeLoansSheet(Workbook wb, List<RawLoanRow> loans) {
        Worksheet ws = wb.newWorksheet("Prestamos del Mes");
        String[] headers = {
            "Código Préstamo", "Fecha Préstamo", "Vencimiento", "Devolución",
            "Estado", "Inscripción", "Título", "Lector", "Identificación", "Sección"
        };
        writeHeaderRow(ws, 0, headers);

        int row = 1;
        for (RawLoanRow l : loans) {
            ws.value(row, 0, safe(l.loanCode()));
            ws.value(row, 1, safe(l.loanedDate()));
            ws.value(row, 2, l.dueDate() != null ? l.dueDate().toString() : "");
            ws.value(row, 3, safe(l.returnedDate()));
            ws.value(row, 4, safe(l.status()));
            ws.value(row, 5, safe(l.itemCode()));
            ws.value(row, 6, safe(l.itemTitle()));
            ws.value(row, 7, safe(l.patronName()));
            ws.value(row, 8, safe(l.patronId()));
            ws.value(row, 9, safe(l.gradeSection()));
            row++;
        }
        ws.width(0, 18);
        ws.width(1, 15);
        ws.width(2, 14);
        ws.width(3, 15);
        ws.width(4, 12);
        ws.width(5, 14);
        ws.width(6, 36);
        ws.width(7, 28);
        ws.width(8, 16);
        ws.width(9, 14);
    }

    private static void writeOverdueSheet(Workbook wb, List<OverdueRow> overdue) {
        Worksheet ws = wb.newWorksheet("Morosidad");
        String[] headers = {
            "Código Préstamo", "Inscripción", "Título", "Lector",
            "Identificación", "Sección", "Teléfono", "Correo", "Vencimiento", "Días Atraso"
        };
        writeHeaderRow(ws, 0, headers);

        int row = 1;
        for (OverdueRow o : overdue) {
            ws.value(row, 0, safe(o.loanCode()));
            ws.value(row, 1, safe(o.itemCode()));
            ws.value(row, 2, safe(o.itemTitle()));
            ws.value(row, 3, safe(o.patronName()));
            ws.value(row, 4, safe(o.patronId()));
            ws.value(row, 5, safe(o.gradeSection()));
            ws.value(row, 6, safe(o.phone()));
            ws.value(row, 7, safe(o.email()));
            ws.value(row, 8, o.dueDate() != null ? o.dueDate().toString() : "");
            ws.value(row, 9, o.daysOverdue());
            row++;
        }
        ws.width(0, 18);
        ws.width(1, 14);
        ws.width(2, 34);
        ws.width(3, 26);
        ws.width(4, 16);
        ws.width(5, 14);
        ws.width(6, 15);
        ws.width(7, 26);
        ws.width(8, 14);
        ws.width(9, 13);
    }

    private static void writeTop10Sheet(
            Workbook wb, List<SimpleRank> topBooks, List<SimpleRank> topPatrons) {
        Worksheet ws = wb.newWorksheet("Top 10");
        writeHeaderRow(ws, 0, new String[]{"#", "Top 10 Libros", "Autor", "Préstamos"});
        int row = 1;
        for (int i = 0; i < topBooks.size(); i++) {
            SimpleRank b = topBooks.get(i);
            ws.value(row, 0, i + 1);
            ws.value(row, 1, safe(b.label()));
            ws.value(row, 2, safe(b.detail()));
            ws.value(row, 3, b.count());
            row++;
        }

        int startPatrons = row + 2;
        writeHeaderRow(ws, startPatrons, new String[]{"#", "Top 10 Lectores", "Sección", "Préstamos"});
        int pRow = startPatrons + 1;
        for (int i = 0; i < topPatrons.size(); i++) {
            SimpleRank p = topPatrons.get(i);
            ws.value(pRow, 0, i + 1);
            ws.value(pRow, 1, safe(p.label()));
            ws.value(pRow, 2, safe(p.detail()));
            ws.value(pRow, 3, p.count());
            pRow++;
        }
        ws.width(0, 6);
        ws.width(1, 38);
        ws.width(2, 24);
        ws.width(3, 14);
    }

    private static void writeCatalogStatusSheet(
            Workbook wb,
            Map<String, Long> conditionCounts,
            long newBooks,
            long newAudiovisuals,
            long damaged,
            long lost) {
        Worksheet ws = wb.newWorksheet("Estado Catalogo");
        writeHeaderRow(ws, 0, new String[]{"Indicador", "Cantidad"});
        ws.value(1, 0, "Nuevos ejemplares de libros (mes)");
        ws.value(1, 1, newBooks);
        ws.value(2, 0, "Nuevos audiovisuales / material didáctico (mes)");
        ws.value(2, 1, newAudiovisuals);
        ws.value(3, 0, "Ejemplares marcados como dañados (mes)");
        ws.value(3, 1, damaged);
        ws.value(4, 0, "Ejemplares marcados como perdidos (mes)");
        ws.value(4, 1, lost);

        writeHeaderRow(ws, 6, new String[]{"Estado Físico Total", "Ejemplares"});
        ws.value(7, 0, "Excelente");
        ws.value(7, 1, conditionCounts.getOrDefault("EXCELLENT", 0L));
        ws.value(8, 0, "Bueno");
        ws.value(8, 1, conditionCounts.getOrDefault("GOOD", 0L));
        ws.value(9, 0, "Regular");
        ws.value(9, 1, conditionCounts.getOrDefault("FAIR", 0L));
        ws.value(10, 0, "Malo");
        ws.value(10, 1, conditionCounts.getOrDefault("POOR", 0L));

        ws.width(0, 44);
        ws.width(1, 16);
    }

    private static void writeHeaderRow(Worksheet ws, int rowIndex, String[] headers) {
        for (int col = 0; col < headers.length; col++) {
            ws.value(rowIndex, col, headers[col]);
            ws.style(rowIndex, col)
                    .bold()
                    .fillColor("059669")
                    .fontColor("FFFFFF")
                    .set();
        }
    }

    private static String safe(String s) {
        return s == null ? "" : s;
    }
}