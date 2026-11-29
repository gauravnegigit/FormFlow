package in.FormFlow.demo.dto.workflow;

import in.FormFlow.demo.enums.WorkflowVersionStatus;
import tools.jackson.databind.JsonNode;

import java.time.LocalDateTime;
import java.util.UUID;

public record WorkflowVersionResponse(
        UUID id,
        UUID workflowDefinitionId,
        UUID formId,
        String name,
        int versionNumber,
        WorkflowVersionStatus status,
        JsonNode graph,
        LocalDateTime publishedAt,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
