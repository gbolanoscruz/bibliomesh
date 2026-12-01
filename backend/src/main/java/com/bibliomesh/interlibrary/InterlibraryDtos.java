package com.bibliomesh.interlibrary;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.OffsetDateTime;

public final class InterlibraryDtos {

    private InterlibraryDtos() {}

    public enum IllStatus {
        REQUESTED,
        APPROVED,
        LOANED_INTERLIBRARY,
        RECEIVED,
        RETURNED_TO_ORIGIN,
        COMPLETED,
        REJECTED,
        CANCELLED
    }

    public record PartnerAvailabilityItem(
            Long lendingSchoolId,
            String lendingSchoolCode,
            String lendingSchoolName,
            Long titleId,
            String isbn,
            String title,
            String author,
            String publisher,
            String publicationYear,
            String deweyCode,
            String coverUrl,
            long availableCopies,
            long totalCopies
    ) {}

    public record CreateIllRequest(
            @NotNull Long lendingSchoolId,
            @NotNull Long titleId,
            LocalDate desiredDueDate,
            String notes,
            Long requestingSchoolId // Opcional, solo usado por SUPER_ADMIN
    ) {}

    public record ApproveIllRequest(
            Long copyId, // Opcional: si viene null, elige automáticamente un ejemplar AVAILABLE
            LocalDate dueDate,
            String notes
    ) {}

    public record NotesRequest(String notes) {}

    public record IllLoanResponse(
            Long id,
            String requestCode,
            String direction, // OUTGOING | INCOMING | ADMIN
            Long requestingSchoolId,
            String requestingSchoolCode,
            String requestingSchoolName,
            Long lendingSchoolId,
            String lendingSchoolCode,
            String lendingSchoolName,
            Long titleId,
            String title,
            String author,
            String isbn,
            Long copyId,
            String copyInscriptionNumber,
            IllStatus status,
            String requestedByEmail,
            String approvedByEmail,
            LocalDate dueDate,
            String requestNotes,
            String responseNotes,
            OffsetDateTime requestedAt,
            OffsetDateTime approvedAt,
            OffsetDateTime dispatchedAt,
            OffsetDateTime receivedAt,
            OffsetDateTime returnedAt,
            OffsetDateTime completedAt
    ) {}
}