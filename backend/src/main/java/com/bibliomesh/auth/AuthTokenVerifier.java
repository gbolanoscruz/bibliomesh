package com.bibliomesh.auth;

import com.bibliomesh.auth.internal.JwtService;
import com.bibliomesh.auth.internal.AdminUserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthTokenVerifier {

    private final JwtService jwtService;
    private final AdminUserRepository adminUserRepository;

    public AuthTokenVerifier(JwtService jwtService, AdminUserRepository adminUserRepository) {
        this.jwtService = jwtService;
        this.adminUserRepository = adminUserRepository;
    }

    public AuthPrincipal requireAdmin(String authorizationHeader) {
        if (authorizationHeader == null || !authorizationHeader.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Falta token Bearer");
        }
        String rawToken = authorizationHeader.substring("Bearer ".length()).trim();
        AuthPrincipal principal = jwtService.verifyToken(rawToken)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token inválido o expirado"));

        AdminUser currentUser = adminUserRepository
            .findByEmailIgnoreCaseAndActiveTrue(principal.email())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Cuenta inactiva o inexistente"));

        if (!principal.role().equals(currentUser.getRole())
            || !java.util.Objects.equals(principal.schoolId(), currentUser.getSchoolId())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token revocado por cambios en la cuenta");
        }

        return principal;
    }
}