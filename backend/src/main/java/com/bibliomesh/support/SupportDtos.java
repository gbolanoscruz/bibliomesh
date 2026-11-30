package com.bibliomesh.support;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class SupportDtos {

    private SupportDtos() {}

    public record CreateSupportIssueRequest(
            @NotBlank
            @Size(max = 20)
            String category, // BUG, QUESTION, ENHANCEMENT

            @NotBlank
            @Size(min = 5, max = 140)
            String title,

            @NotBlank
            @Size(min = 10, max = 3000)
            String description,

            @Size(max = 120)
            String contact,

            @Size(max = 32)
            String schoolCode,

            @Size(max = 40)
            String currentTab,

            @Size(max = 32)
            String userRole,

            // Campo trampa invisible para bots (honeypot)
            @Size(max = 200)
            String website
    ) {}

    public record SupportIssueResponse(
            Integer issueNumber,
            String issueUrl
    ) {}
}