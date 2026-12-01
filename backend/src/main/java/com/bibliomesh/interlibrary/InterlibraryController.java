package com.bibliomesh.interlibrary;

import com.bibliomesh.auth.AuthPrincipal;
import com.bibliomesh.auth.AuthTokenVerifier;
import com.bibliomesh.interlibrary.InterlibraryDtos.ApproveIllRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.CreateIllRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.IllLoanResponse;
import com.bibliomesh.interlibrary.InterlibraryDtos.NotesRequest;
import com.bibliomesh.interlibrary.InterlibraryDtos.PartnerAvailabilityItem;
import com.bibliomesh.interlibrary.internal.InterlibraryService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/interlibrary")
public class InterlibraryController {

    private final InterlibraryService interlibraryService;
    private final AuthTokenVerifier authTokenVerifier;

    public InterlibraryController(
            InterlibraryService interlibraryService,
            AuthTokenVerifier authTokenVerifier) {
        this.interlibraryService = interlibraryService;
        this.authTokenVerifier = authTokenVerifier;
    }

    @GetMapping("/availability")
    public List<PartnerAvailabilityItem> searchPartnerAvailability(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam("q") String query,
            @RequestParam(value = "excludeSchoolId", required = false) Long excludeSchoolId) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.searchPartnerAvailability(query, principal, excludeSchoolId);
    }

    @GetMapping("/loans")
    public List<IllLoanResponse> listLoans(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestParam(value = "direction", defaultValue = "ALL") String direction) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.listLoans(principal, direction);
    }

    @PostMapping("/loans")
    @ResponseStatus(HttpStatus.CREATED)
    public IllLoanResponse createRequest(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @Valid @RequestBody CreateIllRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.createRequest(request, principal);
    }

    @PostMapping("/loans/{id}/approve")
    public IllLoanResponse approve(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) ApproveIllRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.approve(id, request, principal);
    }

    @PostMapping("/loans/{id}/dispatch")
    public IllLoanResponse dispatch(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) NotesRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.dispatch(id, request != null ? request.notes() : null, principal);
    }

    @PostMapping("/loans/{id}/receive")
    public IllLoanResponse receive(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) NotesRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.markReceived(id, request != null ? request.notes() : null, principal);
    }

    @PostMapping("/loans/{id}/return")
    public IllLoanResponse returnToOrigin(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) NotesRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.markReturnedToOrigin(id, request != null ? request.notes() : null, principal);
    }

    @PostMapping("/loans/{id}/complete")
    public IllLoanResponse complete(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) NotesRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.complete(id, request != null ? request.notes() : null, principal);
    }

    @PostMapping("/loans/{id}/reject")
    public IllLoanResponse reject(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) NotesRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.reject(id, request != null ? request.notes() : null, principal);
    }

    @PostMapping("/loans/{id}/cancel")
    public IllLoanResponse cancel(
            @PathVariable Long id,
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody(required = false) NotesRequest request) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        return interlibraryService.cancel(id, request != null ? request.notes() : null, principal);
    }
}