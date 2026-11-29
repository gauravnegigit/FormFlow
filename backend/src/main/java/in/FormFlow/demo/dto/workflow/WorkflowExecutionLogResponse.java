package in.FormFlow.demo.dto.workflow;

import in.FormFlow.demo.enums.WorkflowEventType;

import java.time.LocalDateTime;
import java.util.UUID;

public record WorkflowExecutionLogResponse(
        UUID id,
        String fromNodeId,
        String toNodeId,
        WorkflowEventType eventType,
        UUID actorId,
        String actorName,
        String details,
        LocalDateTime createdAt
) {}
