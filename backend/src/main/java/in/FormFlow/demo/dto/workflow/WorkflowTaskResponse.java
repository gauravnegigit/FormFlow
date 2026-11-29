package in.FormFlow.demo.dto.workflow;

import in.FormFlow.demo.enums.SubmissionStatus;
import in.FormFlow.demo.enums.WorkflowTaskStatus;
import tools.jackson.databind.JsonNode;

import java.time.LocalDateTime;
import java.util.UUID;

public record WorkflowTaskResponse(
        UUID taskId,
        UUID workflowInstanceId,
        UUID submissionId,
        UUID formId,
        String formTitle,
        String nodeId,
        WorkflowTaskStatus taskStatus,
        SubmissionStatus submissionStatus,
        JsonNode answers,
        String category,
        UUID reviewerId,
        String reviewerName,
        LocalDateTime assignedAt,
        LocalDateTime submittedAt,
        LocalDateTime completedAt,
        String rejectionReason
) {}
