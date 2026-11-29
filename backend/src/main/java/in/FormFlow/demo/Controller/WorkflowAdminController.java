package in.FormFlow.demo.Controller;

import in.FormFlow.demo.Service.WorkflowDefinitionService;
import in.FormFlow.demo.dto.workflow.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@PreAuthorize("hasRole('ADMIN')")
public class WorkflowAdminController {

    private final WorkflowDefinitionService workflowDefinitionService;

    public WorkflowAdminController(WorkflowDefinitionService workflowDefinitionService) {
        this.workflowDefinitionService = workflowDefinitionService;
    }

    @PostMapping("/api/forms/{formId}/workflow")
    public ResponseEntity<WorkflowVersionResponse> createWorkflowDraft(
            @PathVariable("formId") UUID formId,
            @Valid @RequestBody SaveWorkflowDraftRequest request) {

        WorkflowVersionResponse response = workflowDefinitionService.createDraft(formId, request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @GetMapping("/api/forms/{formId}/workflow/draft")
    public ResponseEntity<WorkflowVersionResponse> getWorkflowDraft(
            @PathVariable("formId") UUID formId) {

        return ResponseEntity.ok(workflowDefinitionService.getDraft(formId));
    }

    @PutMapping("/api/forms/{formId}/workflow/draft")
    public ResponseEntity<WorkflowVersionResponse> updateWorkflowDraft(
            @PathVariable("formId") UUID formId,
            @Valid @RequestBody SaveWorkflowDraftRequest request) {

        return ResponseEntity.ok(workflowDefinitionService.updateDraft(formId, request));
    }

    @PostMapping("/api/forms/{formId}/workflow/validate")
    public ResponseEntity<WorkflowValidationResponse> validateWorkflow(
            @PathVariable("formId") UUID formId,
            @Valid @RequestBody ValidateWorkflowRequest request) {

        return ResponseEntity.ok(workflowDefinitionService.validateWorkflowGraph(formId, request));
    }

    @PatchMapping("/api/forms/{formId}/workflow/publish")
    public ResponseEntity<WorkflowVersionResponse> publishWorkflow(
            @PathVariable("formId") UUID formId) {

        return ResponseEntity.ok(workflowDefinitionService.publishWorkflow(formId));
    }

    @GetMapping("/api/forms/{formId}/workflow/published")
    public ResponseEntity<WorkflowVersionResponse> getPublishedWorkflow(
            @PathVariable("formId") UUID formId) {

        return ResponseEntity.ok(workflowDefinitionService.getPublishedWorkflow(formId));
    }

    @GetMapping("/api/forms/{formId}/workflow/versions")
    public ResponseEntity<List<WorkflowVersionResponse>> getWorkflowVersions(
            @PathVariable("formId") UUID formId) {

        return ResponseEntity.ok(workflowDefinitionService.getWorkflowVersions(formId));
    }

    @GetMapping("/api/submissions/{submissionId}/workflow")
    public ResponseEntity<WorkflowSubmissionHistoryResponse> getSubmissionWorkflowHistory(
            @PathVariable("submissionId") UUID submissionId) {

        return ResponseEntity.ok(workflowDefinitionService.getSubmissionWorkflowHistory(submissionId));
    }
}
