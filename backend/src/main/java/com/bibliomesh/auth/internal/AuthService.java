package com.bibliomesh.auth.internal;

import com.bibliomesh.auth.AdminUser;
import com.bibliomesh.auth.AuthDtos.AdminSessionResponse;
import com.bibliomesh.auth.AuthDtos.LoginRequest;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuthService {
    private final AdminUserRepository repository;
    private final PasswordService passwordService;
    private final JwtService jwtService;
    private final JdbcTemplate jdbcTemplate;

    public AuthService(
        AdminUserRepository repository,
        PasswordService passwordService,
        JwtService jwtService,
        JdbcTemplate jdbcTemplate
    ) {
        this.repository = repository;
        this.passwordService = passwordService;
        this.jwtService = jwtService;
        this.jdbcTemplate = jdbcTemplate;
    }

    public AdminSessionResponse login(LoginRequest request) {
        AdminUser user = repository.findByEmailIgnoreCaseAndActiveTrue(request.email().trim())
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credenciales inválidas"));

        if (!passwordService.matches(request.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credenciales inválidas");
        }

        String schoolCode = null;
        if (user.getSchoolId() != null) {
            schoolCode = jdbcTemplate.query(
                "SELECT code FROM schools WHERE id = ?",
                rs -> rs.next() ? rs.getString("code") : null,
                user.getSchoolId()
            );
        }

        String token = jwtService.generateToken(user);
        return new AdminSessionResponse(
            token,
            user.getEmail(),
            user.getFullName(),
            user.getRole(),
            user.getSchoolId(),
            schoolCode
        );
    }

    private static final java.util.Set<String> VALID_ROLES =
            java.util.Set.of("SUPER_ADMIN", "SCHOOL_ADMIN", "LIBRARIAN");

    private void requireTeamManager(com.bibliomesh.auth.AuthPrincipal principal) {
        if (!principal.isSuperAdmin() && !"SCHOOL_ADMIN".equals(principal.role())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.FORBIDDEN,
                    "Solo SUPER_ADMIN o SCHOOL_ADMIN pueden gestionar usuarios");
        }
    }

    private com.bibliomesh.auth.AuthDtos.AdminUserResponse toUserResponse(
            com.bibliomesh.auth.AdminUser u) {
        return new com.bibliomesh.auth.AuthDtos.AdminUserResponse(
                u.getId(),
                u.getEmail(),
                u.getFullName(),
                u.getRole(),
                u.getSchoolId(),
                u.isActive(),
                u.getCreatedAt());
    }

    public java.util.List<com.bibliomesh.auth.AuthDtos.AdminUserResponse> listUsers(
            com.bibliomesh.auth.AuthPrincipal principal, Long requestedSchoolId) {
        requireTeamManager(principal);

        java.util.List<com.bibliomesh.auth.AdminUser> users;
        if (principal.isSuperAdmin()) {
            users = (requestedSchoolId != null)
                    ? repository.findBySchoolIdOrderByFullNameAsc(requestedSchoolId)
                    : repository.findAllByOrderByFullNameAsc();
        } else {
            if (principal.schoolId() == null) {
                throw new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.FORBIDDEN,
                        "Tu cuenta no tiene una biblioteca asignada");
            }
            users = repository.findBySchoolIdOrderByFullNameAsc(principal.schoolId());
        }

        return users.stream().map(this::toUserResponse).toList();
    }

    public com.bibliomesh.auth.AuthDtos.AdminUserResponse createUser(
            com.bibliomesh.auth.AuthPrincipal principal,
            com.bibliomesh.auth.AuthDtos.CreateAdminUserRequest request) {
        requireTeamManager(principal);

        String normalizedEmail = request.email().trim().toLowerCase();
        if (repository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.CONFLICT,
                    "Ya existe una cuenta con ese correo");
        }

        String targetRole = request.role().trim().toUpperCase();
        if (!VALID_ROLES.contains(targetRole)) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "Rol inválido: " + targetRole);
        }

        if ("SUPER_ADMIN".equals(targetRole) && !principal.isSuperAdmin()) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.FORBIDDEN,
                    "Solo un SUPER_ADMIN puede crear otro SUPER_ADMIN");
        }

        Long targetSchoolId;
        if ("SUPER_ADMIN".equals(targetRole)) {
            targetSchoolId = null;
        } else if (principal.isSuperAdmin()) {
            if (request.schoolId() == null) {
                throw new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.BAD_REQUEST,
                        "Debes asignar una biblioteca para el rol " + targetRole);
            }
            targetSchoolId = request.schoolId();
        } else {
            // SCHOOL_ADMIN siempre queda forzado a su propia biblioteca
            if (principal.schoolId() == null) {
                throw new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.FORBIDDEN,
                        "Tu cuenta no tiene una biblioteca asignada");
            }
            targetSchoolId = principal.schoolId();
        }

        var user = new com.bibliomesh.auth.AdminUser();
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordService.hash(request.password()));
        user.setFullName(request.fullName().trim());
        user.setRole(targetRole);
        user.setSchoolId(targetSchoolId);
        user.setActive(true);

        return toUserResponse(repository.save(user));
    }

    public com.bibliomesh.auth.AuthDtos.AdminUserResponse setUserActive(
            com.bibliomesh.auth.AuthPrincipal principal, Long userId, boolean active) {
        requireTeamManager(principal);

        var target = repository.findById(userId)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND,
                        "Usuario no encontrado"));

        if (!active && target.getEmail().equalsIgnoreCase(principal.email())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "No puedes desactivar tu propia cuenta");
        }

        if (!principal.isSuperAdmin()) {
            if ("SUPER_ADMIN".equals(target.getRole())
                    || !principal.canManageSchool(target.getSchoolId())) {
                throw new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.FORBIDDEN,
                        "No tienes permiso para modificar usuarios de otra biblioteca");
            }
        }

        target.setActive(active);
        return toUserResponse(repository.save(target));
    }
}