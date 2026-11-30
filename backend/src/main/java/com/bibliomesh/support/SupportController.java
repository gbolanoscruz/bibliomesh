package com.bibliomesh.support;

import com.bibliomesh.support.SupportDtos.CreateSupportIssueRequest;
import com.bibliomesh.support.SupportDtos.SupportIssueResponse;
import com.bibliomesh.support.internal.GitHubIssueService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/public/support")
public class SupportController {

    private final GitHubIssueService gitHubIssueService;

    public SupportController(GitHubIssueService gitHubIssueService) {
        this.gitHubIssueService = gitHubIssueService;
    }

    @PostMapping("/issues")
    @ResponseStatus(HttpStatus.CREATED)
    public SupportIssueResponse createIssue(
            @Valid @RequestBody CreateSupportIssueRequest request,
            HttpServletRequest httpRequest) {
        String forwarded = httpRequest.getHeader("X-Forwarded-For");
        String clientIp = (forwarded != null && !forwarded.isBlank())
                ? forwarded.split(",")[0].trim()
                : httpRequest.getRemoteAddr();
        return gitHubIssueService.createIssue(request, clientIp);
    }
}