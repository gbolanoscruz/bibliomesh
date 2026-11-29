package com.bibliomesh.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public final class AuthDtos {
    private AuthDtos() {}

    public record LoginRequest(
        @NotBlank @Email String email,
        @NotBlank String password
    ) {}

    public record AdminSessionResponse(
        String token,
        String email,
        String fullName,
        String role,
        Long schoolId,
        String schoolCode
    ) {}

    public record AdminUserResponse(
        Long id,
        String email,
        String fullName,
        String role,
        Long schoolId,
        boolean active,
        java.time.OffsetDateTime createdAt
    ) {}

    public record CreateAdminUserRequest(
        @jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Email
        String email,

        @jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Size(min = 8, max = 100)
        String password,

        @jakarta.validation.constraints.NotBlank
        @jakarta.validation.constraints.Size(max = 150)
        String fullName,

        @jakarta.validation.constraints.NotBlank
        String role,

        Long schoolId
    ) {}

    public record UpdateUserActiveRequest(
        boolean active
    ) {}
}