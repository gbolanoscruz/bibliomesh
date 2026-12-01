package com.bibliomesh.schools;

import com.bibliomesh.auth.AuthPrincipal;
import com.bibliomesh.auth.AuthTokenVerifier;
import com.bibliomesh.schools.SchoolDtos.CreateSchoolRequest;
import com.bibliomesh.schools.SchoolDtos.InscriptionCodeResponse;
import com.bibliomesh.schools.SchoolDtos.SchoolResponse;
import com.bibliomesh.schools.SchoolDtos.UpdateSchoolSettingsRequest;
import com.bibliomesh.schools.internal.SchoolService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class SchoolController {

    private final SchoolService schoolService;
    private final AuthTokenVerifier authTokenVerifier;

    public SchoolController(SchoolService schoolService, AuthTokenVerifier authTokenVerifier) {
        this.schoolService = schoolService;
        this.authTokenVerifier = authTokenVerifier;
    }

    // Lectura pública sin login para que los lectores elijan su escuela
    @GetMapping("/public/schools")
    public List<SchoolResponse> listPublicSchools() {
        return schoolService.listActiveSchools();
    }

    @GetMapping("/public/schools/{code}")
    public SchoolResponse getPublicSchool(@PathVariable String code) {
        return schoolService.getByCode(code);
    }

    // Super Admin crea escuelas
    @PostMapping("/admin/schools")
    @ResponseStatus(HttpStatus.CREATED)
    public SchoolResponse createSchool(
        @RequestHeader(value = "Authorization", required = false) String authorization,
        @Valid @RequestBody CreateSchoolRequest request
    ) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        requireSuperAdmin(principal);
        return schoolService.createSchool(request);
    }

    // Admin de esa escuela (o Super Admin) actualiza código / nombre / padding
    @PutMapping("/admin/schools/{schoolId}/settings")
    public SchoolResponse updateSchoolSettings(
        @PathVariable Long schoolId,
        @RequestHeader(value = "Authorization", required = false) String authorization,
        @Valid @RequestBody UpdateSchoolSettingsRequest request
    ) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        requireSchoolScope(principal, schoolId);
        return schoolService.updateSettings(schoolId, request);
    }

    // Generación atómica del siguiente número de inscripción para un libro de la escuela
    @PostMapping("/admin/schools/{schoolId}/inscriptions/next")
    public InscriptionCodeResponse nextInscription(
        @PathVariable Long schoolId,
        @RequestHeader(value = "Authorization", required = false) String authorization
    ) {
        AuthPrincipal principal = authTokenVerifier.requireAdmin(authorization);
        requireSchoolScope(principal, schoolId);
        return schoolService.generateNextInscription(schoolId);
    }

    private void requireSuperAdmin(AuthPrincipal principal) {
        if (!principal.isSuperAdmin()) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN, "Solo SUPER_ADMIN puede crear escuelas"
            );
        }
    }

    private void requireSchoolScope(AuthPrincipal principal, Long targetSchoolId) {
        if (principal.isSuperAdmin()) {
            return;
        }
        boolean isSchoolStaff = "SCHOOL_ADMIN".equals(principal.role())
            || "LIBRARIAN".equals(principal.role());
        if (!isSchoolStaff || !principal.canManageSchool(targetSchoolId)) {
            throw new ResponseStatusException(
                HttpStatus.FORBIDDEN, "No tienes permiso para modificar esta escuela"
            );
        }
    }
}