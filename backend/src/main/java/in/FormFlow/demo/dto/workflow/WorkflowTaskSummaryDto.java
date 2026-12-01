package in.FormFlow.demo.dto.workflow;

import in.FormFlow.demo.enums.WorkflowTaskStatus;

import java.time.LocalDateTime;
import java.util.UUID;

public record WorkflowTaskSummaryDto(
        UUID id,
        String nodeId,
        UUID reviewerId,
        String reviewerName,
        WorkflowTaskStatus status,
        LocalDateTime assignedAt,
        LocalDateTime completedAt,
        String rejectionReason
) {}
