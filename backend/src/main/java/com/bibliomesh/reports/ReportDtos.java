package com.bibliomesh.reports;

import java.time.LocalDate;
import java.util.List;

public final class ReportDtos {

    private ReportDtos() {}

    public enum ReportPeriod {
        DAY, WEEK, MONTH, YEAR
    }

    public record PeriodPoint(
            String label,
            long loanCount
    ) {}

    public record TopBookEntry(
            Long titleId,
            String title,
            String author,
            long loanCount,
            long consultationCount,
            long totalRequests
    ) {}

    public record TopPatronEntry(
            Long patronId,
            String identificationNumber,
            String fullName,
            String gradeSection,
            String patronType,
            long loanCount
    ) {}

    public record OverdueLoanEntry(
            Long loanId,
            String loanCode,
            String itemCode,
            String itemTitle,
            String patronName,
            String patronIdentification,
            String gradeSection,
            String phone,
            String email,
            LocalDate dueDate,
            long daysOverdue
    ) {}

    public record ReportsOverviewResponse(
            String period,
            long totalLoansInPeriod,
            long overdueCount,
            List<PeriodPoint> loansByPeriod,
            List<TopBookEntry> topBooks,
            List<TopPatronEntry> topPatrons,
            List<OverdueLoanEntry> overdueLoans
    ) {}
}