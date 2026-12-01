package com.bibliomesh.reports;

import com.bibliomesh.auth.AuthTokenVerifier;
import com.bibliomesh.reports.ReportDtos.ReportPeriod;
import com.bibliomesh.reports.ReportDtos.ReportsOverviewResponse;
import com.bibliomesh.reports.internal.ReportsService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/reports")
public class ReportsController {

    private final ReportsService reportsService;
    private final AuthTokenVerifier authTokenVerifier;

    public ReportsController(
            ReportsService reportsService,
            AuthTokenVerifier authTokenVerifier) {
        this.reportsService = reportsService;
        this.authTokenVerifier = authTokenVerifier;
    }

    @GetMapping("/overview")
    public ReportsOverviewResponse getOverview(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @RequestParam(name = "period", defaultValue = "MONTH") ReportPeriod period,
            @RequestParam(name = "school", required = false) String school) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return reportsService.getOverview(period, school, principal);
    }
}