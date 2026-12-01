package com.bibliomesh.circulation;

import com.bibliomesh.auth.AuthTokenVerifier;
import com.bibliomesh.circulation.CirculationDtos.CheckoutRequest;
import com.bibliomesh.circulation.CirculationDtos.DashboardStatsResponse;
import com.bibliomesh.circulation.CirculationDtos.LoanResponse;
import com.bibliomesh.circulation.CirculationDtos.ReturnRequest;
import com.bibliomesh.circulation.CirculationDtos.RoomConsultationRequest;
import com.bibliomesh.circulation.CirculationDtos.RoomConsultationResponse;
import com.bibliomesh.circulation.internal.CirculationService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;

@RestController
@RequestMapping("/api/circulation")
public class CirculationController {

    private final CirculationService circulationService;
    private final AuthTokenVerifier authTokenVerifier;

    public CirculationController(
            CirculationService circulationService,
            AuthTokenVerifier authTokenVerifier) {
        this.circulationService = circulationService;
        this.authTokenVerifier = authTokenVerifier;
    }

    @GetMapping("/stats")
    public DashboardStatsResponse getStats(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @org.springframework.web.bind.annotation.RequestParam(name = "school", required = false) String school) {
        var principal = (authorization != null && !authorization.isBlank())
                ? authTokenVerifier.requireAdmin(authorization)
                : null;
        return circulationService.getDashboardStats(school, principal);
    }

    @GetMapping("/loans/active")
    public List<LoanResponse> listActiveLoans(
            @RequestHeader(name = "Authorization", required = false) String authorization) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return circulationService.listActiveLoans(principal);
    }

    @GetMapping("/loans/history")
    public List<LoanResponse> listReturnedHistory(
            @RequestHeader(name = "Authorization", required = false) String authorization) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return circulationService.listRecentReturnedLoans(principal);
    }

    @PostMapping("/loans")
    @ResponseStatus(HttpStatus.CREATED)
    public LoanResponse checkout(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody CheckoutRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return circulationService.checkout(request, principal);
    }

    @PostMapping("/returns")
    public LoanResponse returnItem(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody ReturnRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return circulationService.returnItem(request.itemCode(), principal);
    }

    @GetMapping("/room-consultations")
    public List<RoomConsultationResponse> listRecentRoomConsultations(
            @RequestHeader(name = "Authorization", required = false) String authorization) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return circulationService.listRecentRoomConsultations(principal);
    }

    @PostMapping("/room-consultations")
    @ResponseStatus(HttpStatus.CREATED)
    public RoomConsultationResponse registerRoomConsultation(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody RoomConsultationRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return circulationService.registerRoomConsultation(request, principal);
    }

    @DeleteMapping("/room-consultations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteRoomConsultation(
            @PathVariable Long id,
            @RequestHeader(name = "Authorization", required = false) String authorization) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        circulationService.deleteRoomConsultation(id, principal);
    }    
}