package in.FormFlow.demo.exception;

import java.util.List;

public class WorkflowValidationException extends RuntimeException {

    private final List<String> errors;

    public WorkflowValidationException(List<String> errors) {
        super(errors != null && !errors.isEmpty() ? errors.get(0) : "Invalid workflow graph");
        this.errors = errors != null ? List.copyOf(errors) : List.of();
    }

    public List<String> getErrors() {
        return errors;
    }
}
