package in.FormFlow.demo.dto.workflow;

import jakarta.validation.constraints.NotNull;
import tools.jackson.databind.JsonNode;

public record ValidateWorkflowRequest(

        @NotNull(message = "Workflow graph is required")
        JsonNode graph
) {}
