package in.FormFlow.demo.Service;

import in.FormFlow.demo.enums.WorkflowConditionOperator;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Locale;
import java.util.Map;

@Component
public class WorkflowConditionEvaluator {

    public boolean evaluate(
            WorkflowGraphValidator.WorkflowNodeDef conditionNode,
            JsonNode answers,
            JsonNode formSchema) {

        JsonNode config = conditionNode.config();
        String fieldId = config.get("fieldId").asString().trim();
        WorkflowConditionOperator operator = WorkflowConditionOperator.valueOf(
                config.get("operator").asString().trim().toUpperCase(Locale.ROOT));

        Map<String, JsonNode> schemaFields = WorkflowGraphValidator.extractSchemaFields(formSchema);
        JsonNode schemaField = schemaFields.get(fieldId);
        if (schemaField == null) {
            throw new IllegalStateException("Workflow condition references missing schema field: " + fieldId);
        }

        String fieldType = schemaField.get("type").asString().trim().toLowerCase(Locale.ROOT);
        JsonNode actualNode = (answers != null && answers.isObject()) ? answers.get(fieldId) : null;

        if (operator == WorkflowConditionOperator.IS_EMPTY) {
            return isEmpty(actualNode);
        }
        if (operator == WorkflowConditionOperator.IS_NOT_EMPTY) {
            return !isEmpty(actualNode);
        }

        if (actualNode == null || actualNode.isNull()) {
            return operator == WorkflowConditionOperator.NOT_EQUALS;
        }

        JsonNode expectedNode = config.get("value");

        return switch (fieldType) {
            case "number" -> evaluateNumber(actualNode, expectedNode, operator);
            case "date" -> evaluateDate(actualNode, expectedNode, operator);
            case "datetime" -> evaluateDateTime(actualNode, expectedNode, operator);
            case "checkbox" -> {
                JsonNode options = schemaField.get("options");
                if (options != null && options.isArray() && !options.isEmpty()) {
                    yield evaluateArrayContains(actualNode, expectedNode);
                }
                yield evaluateBoolean(actualNode, expectedNode, operator);
            }
            case "multiselect" -> evaluateArrayContains(actualNode, expectedNode);
            default -> evaluateString(actualNode, expectedNode, operator);
        };
    }

    private boolean isEmpty(JsonNode value) {
        if (value == null || value.isNull()) {
            return true;
        }
        if (value.isString()) {
            return value.asString().isBlank();
        }
        if (value.isArray()) {
            return value.isEmpty();
        }
        return false;
    }

    private boolean evaluateNumber(JsonNode actualNode, JsonNode expectedNode, WorkflowConditionOperator op) {
        if (!actualNode.isNumber() || expectedNode == null || !expectedNode.isNumber()) {
            return op == WorkflowConditionOperator.NOT_EQUALS;
        }
        BigDecimal actual = actualNode.decimalValue();
        BigDecimal expected = expectedNode.decimalValue();
        int cmp = actual.compareTo(expected);
        return compareResult(cmp, op);
    }

    private boolean evaluateDate(JsonNode actualNode, JsonNode expectedNode, WorkflowConditionOperator op) {
        if (!actualNode.isString() || expectedNode == null || !expectedNode.isString()) {
            return op == WorkflowConditionOperator.NOT_EQUALS;
        }
        LocalDate actual = LocalDate.parse(actualNode.asString().trim());
        LocalDate expected = LocalDate.parse(expectedNode.asString().trim());
        return compareResult(actual.compareTo(expected), op);
    }

    private boolean evaluateDateTime(JsonNode actualNode, JsonNode expectedNode, WorkflowConditionOperator op) {
        if (!actualNode.isString() || expectedNode == null || !expectedNode.isString()) {
            return op == WorkflowConditionOperator.NOT_EQUALS;
        }
        Instant actual = WorkflowGraphValidator.parseDateTimeInstant(actualNode.asString().trim());
        Instant expected = WorkflowGraphValidator.parseDateTimeInstant(expectedNode.asString().trim());
        if (actual == null || expected == null) {
            return op == WorkflowConditionOperator.NOT_EQUALS;
        }
        return compareResult(actual.compareTo(expected), op);
    }

    private boolean evaluateBoolean(JsonNode actualNode, JsonNode expectedNode, WorkflowConditionOperator op) {
        if (!actualNode.isBoolean() || expectedNode == null || !expectedNode.isBoolean()) {
            return op == WorkflowConditionOperator.NOT_EQUALS;
        }
        boolean equal = actualNode.asBoolean() == expectedNode.asBoolean();
        return op == WorkflowConditionOperator.EQUALS ? equal : !equal;
    }

    private boolean evaluateArrayContains(JsonNode actualNode, JsonNode expectedNode) {
        if (!actualNode.isArray() || expectedNode == null || !expectedNode.isString()) {
            return false;
        }
        String expected = expectedNode.asString().trim();
        for (JsonNode item : actualNode) {
            if (item != null && item.isString() && item.asString().trim().equals(expected)) {
                return true;
            }
        }
        return false;
    }

    private boolean evaluateString(JsonNode actualNode, JsonNode expectedNode, WorkflowConditionOperator op) {
        if (!actualNode.isString() || expectedNode == null || !expectedNode.isString()) {
            return op == WorkflowConditionOperator.NOT_EQUALS;
        }
        String actual = actualNode.asString().trim();
        String expected = expectedNode.asString().trim();
        return switch (op) {
            case EQUALS -> actual.equals(expected);
            case NOT_EQUALS -> !actual.equals(expected);
            case CONTAINS -> actual.contains(expected);
            default -> false;
        };
    }

    private boolean compareResult(int cmp, WorkflowConditionOperator op) {
        return switch (op) {
            case EQUALS -> cmp == 0;
            case NOT_EQUALS -> cmp != 0;
            case GREATER_THAN -> cmp > 0;
            case GREATER_THAN_OR_EQUAL -> cmp >= 0;
            case LESS_THAN -> cmp < 0;
            case LESS_THAN_OR_EQUAL -> cmp <= 0;
            default -> false;
        };
    }
}
