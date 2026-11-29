package in.FormFlow.demo.dto.workflow;

import java.util.List;

public record WorkflowValidationResponse(
        boolean valid,
        List<String> errors
) {}
