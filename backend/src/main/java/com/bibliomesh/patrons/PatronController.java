package com.bibliomesh.patrons;

import com.bibliomesh.auth.AuthTokenVerifier;
import com.bibliomesh.patrons.PatronDtos.PatronResponse;
import com.bibliomesh.patrons.PatronDtos.UpsertPatronRequest;
import com.bibliomesh.patrons.internal.PatronService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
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
@RequestMapping("/api/patrons")
public class PatronController {

    private final PatronService patronService;
    private final AuthTokenVerifier authTokenVerifier;

    public PatronController(
            PatronService patronService,
            AuthTokenVerifier authTokenVerifier) {
        this.patronService = patronService;
        this.authTokenVerifier = authTokenVerifier;
    }

    @GetMapping
    public List<PatronResponse> search(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @RequestParam(name = "q", required = false) String query) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return patronService.search(query, principal);
    }

    @GetMapping("/{identificationNumber}")
    public PatronResponse getByIdentification(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @PathVariable String identificationNumber) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return patronService.getByIdentification(identificationNumber, principal);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PatronResponse upsert(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @Valid @RequestBody UpsertPatronRequest request) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        return patronService.upsert(request, principal);
    }

    @DeleteMapping("/{identificationNumber}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deactivate(
            @RequestHeader(name = "Authorization", required = false) String authorization,
            @PathVariable String identificationNumber) {
        var principal = authTokenVerifier.requireAdmin(authorization);
        patronService.deactivate(identificationNumber, principal);
    }
}