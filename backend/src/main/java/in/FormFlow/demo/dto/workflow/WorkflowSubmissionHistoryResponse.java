package in.FormFlow.demo.dto.workflow;

import in.FormFlow.demo.enums.WorkflowInstanceStatus;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

public record WorkflowSubmissionHistoryResponse(
        UUID instanceId,
        UUID submissionId,
        UUID formId,
        UUID workflowVersionId,
        int versionNumber,
        WorkflowInstanceStatus status,
        String currentNodeId,
        LocalDateTime startedAt,
        LocalDateTime completedAt,
        List<WorkflowTaskSummaryDto> tasks,
        List<WorkflowExecutionLogResponse> logs
) {}
