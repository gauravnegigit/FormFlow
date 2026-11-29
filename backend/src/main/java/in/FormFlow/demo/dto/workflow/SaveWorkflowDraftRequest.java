package in.FormFlow.demo.dto.workflow;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

public record SaveWorkflowDraftRequest(

        @Size(max = 255, message = "Workflow name cannot exceed 255 characters")
        String name,

        @NotNull(message = "Workflow graph is required")
        JsonNode graph
) {}
