package com.bibliomesh.auth;

import com.bibliomesh.auth.AuthDtos.AdminSessionResponse;
import com.bibliomesh.auth.AuthDtos.AdminUserResponse;
import com.bibliomesh.auth.AuthDtos.CreateAdminUserRequest;
import com.bibliomesh.auth.AuthDtos.LoginRequest;
import com.bibliomesh.auth.AuthDtos.UpdateUserActiveRequest;
import com.bibliomesh.auth.internal.AuthService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AuthTokenVerifier tokenVerifier;

    public AuthController(AuthService authService, AuthTokenVerifier tokenVerifier) {
        this.authService = authService;
        this.tokenVerifier = tokenVerifier;
    }

    @PostMapping("/login")
    public AdminSessionResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @GetMapping("/users")
    public List<AdminUserResponse> listUsers(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(name = "schoolId", required = false) Long schoolId) {
        AuthPrincipal principal = tokenVerifier.requireAdmin(authHeader);
        return authService.listUsers(principal, schoolId);
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public AdminUserResponse createUser(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @Valid @RequestBody CreateAdminUserRequest request) {
        AuthPrincipal principal = tokenVerifier.requireAdmin(authHeader);
        return authService.createUser(principal, request);
    }

    @PatchMapping("/users/{id}/active")
    public AdminUserResponse setUserActive(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody UpdateUserActiveRequest request) {
        AuthPrincipal principal = tokenVerifier.requireAdmin(authHeader);
        return authService.setUserActive(principal, id, request.active());
    }
}