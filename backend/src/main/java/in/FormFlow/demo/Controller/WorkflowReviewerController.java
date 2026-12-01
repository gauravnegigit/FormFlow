package in.FormFlow.demo.Controller;

import in.FormFlow.demo.Service.WorkflowEngineService;
import in.FormFlow.demo.dto.common.PageResponse;
import in.FormFlow.demo.dto.form.RejectSubmissionRequest;
import in.FormFlow.demo.dto.workflow.WorkflowTaskResponse;
import in.FormFlow.demo.enums.WorkflowTaskStatus;
import jakarta.validation.Valid;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/reviewer/workflow-tasks")
@PreAuthorize("hasRole('REVIEWER')")
public class WorkflowReviewerController {

    private final WorkflowEngineService workflowEngineService;

    public WorkflowReviewerController(WorkflowEngineService workflowEngineService) {
        this.workflowEngineService = workflowEngineService;
    }

    @GetMapping
    public ResponseEntity<PageResponse<WorkflowTaskResponse>> getAssignedTasks(
            @RequestParam(name = "status", required = false) WorkflowTaskStatus status,
            @PageableDefault(size = 20, sort = "assignedAt", direction = Sort.Direction.DESC) Pageable pageable) {

        return ResponseEntity.ok(workflowEngineService.getAssignedTasks(status, pageable));
    }

    @GetMapping("/{taskId}")
    public ResponseEntity<WorkflowTaskResponse> getAssignedTaskById(
            @PathVariable("taskId") UUID taskId) {

        return ResponseEntity.ok(workflowEngineService.getAssignedTaskById(taskId));
    }

    @PatchMapping("/{taskId}/approve")
    public ResponseEntity<WorkflowTaskResponse> approveTask(
            @PathVariable("taskId") UUID taskId) {

        return ResponseEntity.ok(workflowEngineService.approveTask(taskId));
    }

    @PatchMapping("/{taskId}/reject")
    public ResponseEntity<WorkflowTaskResponse> rejectTask(
            @PathVariable("taskId") UUID taskId,
            @Valid @RequestBody RejectSubmissionRequest request) {

        return ResponseEntity.ok(workflowEngineService.rejectTask(taskId, request));
    }
}
