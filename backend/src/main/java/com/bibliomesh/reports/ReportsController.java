package com.bibliomesh.reports;

import com.bibliomesh.auth.AuthTokenVerifier;
import com.bibliomesh.reports.ReportDtos.ReportPeriod;
import com.bibliomesh.reports.ReportDtos.ReportsOverviewResponse;
import com.bibliomesh.reports.internal.MonthlyReportService;
import com.bibliomesh.reports.internal.ReportsService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.YearMonth;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/reports")
public class ReportsController {

    private final ReportsService reportsService;
    private final AuthTokenVerifier authTokenVerifier;
    private final MonthlyReportService monthlyReportService;
    private final String cronSecret;

    public ReportsController(
            ReportsService reportsService,
            AuthTokenVerifier authTokenVerifier,
            MonthlyReportService monthlyReportService,
            @Value("${app.reports.cron-secret:}") String cronSecret) {
        this.reportsService = reportsService;
        this.authTokenVerifier = authTokenVerifier;
        this.monthlyReportService = monthlyReportService;
        this.cronSecret = cronSecret;
    }

    @GetMapping("/overview")
    public ReportsOverviewResponse getOverview(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @RequestParam(name = "period", defaultValue = "MONTH") ReportPeriod period,
            @RequestParam(name = "school", required = false) String school) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return reportsService.getOverview(period, school, principal);
    }

    @PostMapping("/monthly-digest/dispatch")
    public MonthlyReportService.DispatchSummary dispatchMonthlyDigest(
            @RequestHeader(name = "X-Cron-Secret", required = false) String providedSecret,
            @RequestParam(name = "month", required = false) String month) {
        if (cronSecret == null || cronSecret.isBlank()
                || providedSecret == null
                || !MessageDigest.isEqual(
                        cronSecret.getBytes(StandardCharsets.UTF_8),
                        providedSecret.getBytes(StandardCharsets.UTF_8))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Cron secret inválido");
        }
        YearMonth targetMonth = (month != null && !month.isBlank())
                ? YearMonth.parse(month.trim())
                : null;
        return monthlyReportService.dispatchMonthlyReports(targetMonth);
    }
}