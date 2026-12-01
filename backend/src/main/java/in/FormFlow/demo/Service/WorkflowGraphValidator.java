package in.FormFlow.demo.Service;

import in.FormFlow.demo.Entity.Form;
import in.FormFlow.demo.Entity.User;
import in.FormFlow.demo.Repository.UserRepository;
import in.FormFlow.demo.enums.UserRole;
import in.FormFlow.demo.enums.WorkflowConditionOperator;
import in.FormFlow.demo.enums.WorkflowNodeType;
import in.FormFlow.demo.exception.WorkflowValidationException;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.*;

@Component
public class WorkflowGraphValidator {

    private static final Map<String, Set<WorkflowConditionOperator>> OPERATORS_BY_TYPE = Map.ofEntries(
            Map.entry("text", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.CONTAINS, WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("textarea", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.CONTAINS, WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("email", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.CONTAINS, WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("phone", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.CONTAINS, WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("url", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.CONTAINS, WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("number", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.GREATER_THAN, WorkflowConditionOperator.GREATER_THAN_OR_EQUAL,
                    WorkflowConditionOperator.LESS_THAN, WorkflowConditionOperator.LESS_THAN_OR_EQUAL,
                    WorkflowConditionOperator.IS_EMPTY, WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("date", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.GREATER_THAN, WorkflowConditionOperator.GREATER_THAN_OR_EQUAL,
                    WorkflowConditionOperator.LESS_THAN, WorkflowConditionOperator.LESS_THAN_OR_EQUAL,
                    WorkflowConditionOperator.IS_EMPTY, WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("datetime", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.GREATER_THAN, WorkflowConditionOperator.GREATER_THAN_OR_EQUAL,
                    WorkflowConditionOperator.LESS_THAN, WorkflowConditionOperator.LESS_THAN_OR_EQUAL,
                    WorkflowConditionOperator.IS_EMPTY, WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("select", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.IS_EMPTY, WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("multiselect", EnumSet.of(
                    WorkflowConditionOperator.CONTAINS, WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY)),
            Map.entry("checkbox", EnumSet.of(
                    WorkflowConditionOperator.EQUALS, WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.CONTAINS, WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY))
    );

    private final UserRepository userRepository;

    public WorkflowGraphValidator(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public ParsedGraph validateAndParse(JsonNode graphJson, Form form) {
        List<String> errors = new ArrayList<>();

        if (graphJson == null || !graphJson.isObject()) {
            throw new WorkflowValidationException(List.of("Workflow graph must be a JSON object"));
        }

        JsonNode nodesNode = graphJson.get("nodes");
        JsonNode edgesNode = graphJson.get("edges");
        if (nodesNode == null || !nodesNode.isArray() || nodesNode.isEmpty()) {
            errors.add("Workflow graph must contain a non-empty 'nodes' array");
        }
        if (edgesNode == null || !edgesNode.isArray()) {
            errors.add("Workflow graph must contain an 'edges' array");
        }
        if (!errors.isEmpty()) {
            throw new WorkflowValidationException(errors);
        }

        Map<String, WorkflowNodeDef> nodesById = parseNodes(nodesNode, errors);
        List<WorkflowEdgeDef> edges = parseEdges(edgesNode, nodesById, errors);

        Map<String, List<WorkflowEdgeDef>> outgoingByNode = new LinkedHashMap<>();
        for (String nodeId : nodesById.keySet()) {
            outgoingByNode.put(nodeId, new ArrayList<>());
        }
        for (WorkflowEdgeDef edge : edges) {
            List<WorkflowEdgeDef> list = outgoingByNode.get(edge.source());
            if (list != null) {
                list.add(edge);
            }
        }

        WorkflowNodeDef startNode = validateCardinalityAndDegrees(nodesById, outgoingByNode, errors);

        if (startNode != null && errors.isEmpty()) {
            validateTopology(startNode.id(), nodesById, outgoingByNode, errors);
        } else if (!nodesById.isEmpty()) {
            // Still check cycles even if START cardinality failed
            detectCyclesAcrossAllNodes(nodesById, outgoingByNode, errors);
        }

        validateNodeConfigurations(nodesById.values(), form, errors);

        if (!errors.isEmpty()) {
            throw new WorkflowValidationException(errors);
        }

        return new ParsedGraph(startNode.id(), nodesById, outgoingByNode);
    }

    /**
     * Parses a previously validated published graph for runtime execution.
     */
    public ParsedGraph parseForExecution(JsonNode graphJson) {
        if (graphJson == null || !graphJson.isObject()) {
            throw new IllegalStateException("Published workflow graph is corrupted");
        }
        List<String> errors = new ArrayList<>();
        Map<String, WorkflowNodeDef> nodesById = parseNodes(graphJson.get("nodes"), errors);
        List<WorkflowEdgeDef> edges = parseEdges(graphJson.get("edges"), nodesById, errors);

        Map<String, List<WorkflowEdgeDef>> outgoingByNode = new LinkedHashMap<>();
        for (String nodeId : nodesById.keySet()) {
            outgoingByNode.put(nodeId, new ArrayList<>());
        }
        for (WorkflowEdgeDef edge : edges) {
            outgoingByNode.get(edge.source()).add(edge);
        }

        String startId = nodesById.values().stream()
                .filter(n -> n.type() == WorkflowNodeType.START)
                .map(WorkflowNodeDef::id)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("Published workflow graph has no START node"));

        return new ParsedGraph(startId, nodesById, outgoingByNode);
    }

    private Map<String, WorkflowNodeDef> parseNodes(JsonNode nodesNode, List<String> errors) {
        Map<String, WorkflowNodeDef> nodesById = new LinkedHashMap<>();

        for (int i = 0; i < nodesNode.size(); i++) {
            JsonNode n = nodesNode.get(i);
            if (n == null || !n.isObject()) {
                errors.add("Node at index " + i + " must be a JSON object");
                continue;
            }

            if (!n.hasNonNull("id") || !n.get("id").isString() || n.get("id").asString().isBlank()) {
                errors.add("Node at index " + i + " must have a non-blank string 'id'");
                continue;
            }
            String id = n.get("id").asString().trim();
            if (id.length() > 100) {
                errors.add("Node ID '" + id + "' exceeds 100 characters");
            }
            if (nodesById.containsKey(id)) {
                errors.add("Duplicate node ID: " + id);
                continue;
            }

            WorkflowNodeType type = parseNodeType(n, id, errors);
            validatePosition(n.get("position"), id, errors);

            JsonNode config = n.get("config");
            if (config != null && !config.isNull() && !config.isObject()) {
                errors.add("Node '" + id + "' has invalid 'config'; expected JSON object");
            }

            if (type != null) {
                nodesById.put(id, new WorkflowNodeDef(id, type, config));
            }
        }
        return nodesById;
    }

    private WorkflowNodeType parseNodeType(JsonNode n, String id, List<String> errors) {
        if (!n.hasNonNull("type") || !n.get("type").isString() || n.get("type").asString().isBlank()) {
            errors.add("Node '" + id + "' must define a string 'type'");
            return null;
        }
        String rawType = n.get("type").asString().trim().toUpperCase(Locale.ROOT);
        try {
            return WorkflowNodeType.valueOf(rawType);
        } catch (IllegalArgumentException ex) {
            errors.add("Unsupported workflow node type '" + n.get("type").asString() + "' for node '" + id + "'");
            return null;
        }
    }

    private void validatePosition(JsonNode pos, String id, List<String> errors) {
        if (pos == null || !pos.isObject()
                || !pos.hasNonNull("x") || !pos.get("x").isNumber()
                || !pos.hasNonNull("y") || !pos.get("y").isNumber()) {
            errors.add("Node '" + id + "' must define a numeric 'position' object with 'x' and 'y'");
        }
    }

    private List<WorkflowEdgeDef> parseEdges(
            JsonNode edgesNode,
            Map<String, WorkflowNodeDef> nodesById,
            List<String> errors) {

        List<WorkflowEdgeDef> edges = new ArrayList<>();
        Set<String> seenEdgeIds = new HashSet<>();

        for (int i = 0; i < edgesNode.size(); i++) {
            JsonNode e = edgesNode.get(i);
            if (e == null || !e.isObject()) {
                errors.add("Edge at index " + i + " must be a JSON object");
                continue;
            }
            if (!e.hasNonNull("id") || !e.get("id").isString() || e.get("id").asString().isBlank()) {
                errors.add("Edge at index " + i + " must have a non-blank string 'id'");
                continue;
            }
            String edgeId = e.get("id").asString().trim();
            if (!seenEdgeIds.add(edgeId)) {
                errors.add("Duplicate edge ID: " + edgeId);
                continue;
            }

            String source = getStringField(e, "source");
            String target = getStringField(e, "target");
            if (source == null || target == null) {
                errors.add("Edge '" + edgeId + "' must define non-blank 'source' and 'target'");
                continue;
            }
            if (!nodesById.containsKey(source)) {
                errors.add("Edge '" + edgeId + "' references unknown source node: " + source);
                continue;
            }
            if (!nodesById.containsKey(target)) {
                errors.add("Edge '" + edgeId + "' references unknown target node: " + target);
                continue;
            }
            if (source.equals(target)) {
                errors.add("Edge '" + edgeId + "' forms a self-loop on node: " + source);
                continue;
            }

            String rawBranch = getStringField(e, "branch");
            if (rawBranch == null) {
                rawBranch = getStringField(e, "label");
            }
            String branch = rawBranch != null ? rawBranch.toUpperCase(Locale.ROOT) : null;

            edges.add(new WorkflowEdgeDef(edgeId, source, target, branch));
        }
        return edges;
    }

    private WorkflowNodeDef validateCardinalityAndDegrees(
            Map<String, WorkflowNodeDef> nodesById,
            Map<String, List<WorkflowEdgeDef>> outgoingByNode,
            List<String> errors) {

        List<WorkflowNodeDef> startNodes = new ArrayList<>();
        List<WorkflowNodeDef> endNodes = new ArrayList<>();

        for (WorkflowNodeDef node : nodesById.values()) {
            List<WorkflowEdgeDef> out = outgoingByNode.getOrDefault(node.id(), List.of());
            switch (node.type()) {
                case START -> {
                    startNodes.add(node);
                    if (out.size() != 1) {
                        errors.add("START node '" + node.id() + "' must have exactly 1 outgoing edge");
                    }
                }
                case END -> {
                    endNodes.add(node);
                    if (!out.isEmpty()) {
                        errors.add("END node '" + node.id() + "' must have no outgoing edges");
                    }
                }
                case REVIEWER -> {
                    if (out.size() != 1) {
                        errors.add("REVIEWER node '" + node.id() + "' must have exactly 1 outgoing edge");
                    }
                }
                case CONDITION -> {
                    if (out.size() != 2) {
                        errors.add("CONDITION node '" + node.id() + "' must have exactly 2 outgoing edges (TRUE and FALSE)");
                    } else {
                        Set<String> branches = new HashSet<>();
                        for (WorkflowEdgeDef edge : out) {
                            if (!"TRUE".equals(edge.branch()) && !"FALSE".equals(edge.branch())) {
                                errors.add("CONDITION edge '" + edge.id() + "' from '" + node.id()
                                        + "' must specify branch/label 'TRUE' or 'FALSE'");
                            } else if (!branches.add(edge.branch())) {
                                errors.add("CONDITION node '" + node.id()
                                        + "' has duplicate branch '" + edge.branch() + "'");
                            }
                        }
                        if (!branches.containsAll(Set.of("TRUE", "FALSE"))) {
                            errors.add("CONDITION node '" + node.id() + "' must have both TRUE and FALSE outgoing branches");
                        }
                    }
                }
            }
        }

        if (startNodes.size() != 1) {
            errors.add("Workflow must contain exactly one START node (found " + startNodes.size() + ")");
        }
        if (endNodes.isEmpty()) {
            errors.add("Workflow must contain at least one END node");
        }

        return startNodes.size() == 1 ? startNodes.get(0) : null;
    }

    private void validateTopology(
            String startId,
            Map<String, WorkflowNodeDef> nodesById,
            Map<String, List<WorkflowEdgeDef>> outgoingByNode,
            List<String> errors) {

        // 1. Reachability from START
        Set<String> reachable = new LinkedHashSet<>();
        Deque<String> queue = new ArrayDeque<>();
        queue.add(startId);
        reachable.add(startId);

        while (!queue.isEmpty()) {
            String current = queue.poll();
            for (WorkflowEdgeDef edge : outgoingByNode.getOrDefault(current, List.of())) {
                if (reachable.add(edge.target())) {
                    queue.add(edge.target());
                }
            }
        }

        for (String nodeId : nodesById.keySet()) {
            if (!reachable.contains(nodeId)) {
                errors.add("Node '" + nodeId + "' is not reachable from START");
            }
        }

        // 2. Cycle detection across all nodes
        boolean hasCycles = detectCyclesAcrossAllNodes(nodesById, outgoingByNode, errors);

        // 3. Verify every node can reach an END node when acyclic
        if (!hasCycles) {
            Map<String, Boolean> canReachEndMemo = new HashMap<>();
            for (String nodeId : nodesById.keySet()) {
                if (!canReachEnd(nodeId, nodesById, outgoingByNode, canReachEndMemo)) {
                    errors.add("Path from node '" + nodeId + "' does not reach any END node");
                }
            }
        }
    }

    private boolean detectCyclesAcrossAllNodes(
            Map<String, WorkflowNodeDef> nodesById,
            Map<String, List<WorkflowEdgeDef>> outgoingByNode,
            List<String> errors) {

        Map<String, Integer> state = new HashMap<>(); // 0/null=unvisited, 1=visiting, 2=visited
        boolean cycleFound = false;

        for (String nodeId : nodesById.keySet()) {
            if (state.getOrDefault(nodeId, 0) == 0) {
                if (dfsCycle(nodeId, outgoingByNode, state, errors)) {
                    cycleFound = true;
                }
            }
        }
        return cycleFound;
    }

    private boolean dfsCycle(
            String nodeId,
            Map<String, List<WorkflowEdgeDef>> outgoingByNode,
            Map<String, Integer> state,
            List<String> errors) {

        state.put(nodeId, 1);
        boolean found = false;
        for (WorkflowEdgeDef edge : outgoingByNode.getOrDefault(nodeId, List.of())) {
            int targetState = state.getOrDefault(edge.target(), 0);
            if (targetState == 1) {
                errors.add("Workflow graph contains a cycle involving node '" + edge.target() + "'");
                found = true;
            } else if (targetState == 0) {
                if (dfsCycle(edge.target(), outgoingByNode, state, errors)) {
                    found = true;
                }
            }
        }
        state.put(nodeId, 2);
        return found;
    }

    private boolean canReachEnd(
            String nodeId,
            Map<String, WorkflowNodeDef> nodesById,
            Map<String, List<WorkflowEdgeDef>> outgoingByNode,
            Map<String, Boolean> memo) {

        Boolean cached = memo.get(nodeId);
        if (cached != null) {
            return cached;
        }
        WorkflowNodeDef node = nodesById.get(nodeId);
        if (node.type() == WorkflowNodeType.END) {
            memo.put(nodeId, true);
            return true;
        }
        for (WorkflowEdgeDef edge : outgoingByNode.getOrDefault(nodeId, List.of())) {
            if (canReachEnd(edge.target(), nodesById, outgoingByNode, memo)) {
                memo.put(nodeId, true);
                return true;
            }
        }
        memo.put(nodeId, false);
        return false;
    }

    private void validateNodeConfigurations(
            Collection<WorkflowNodeDef> nodes,
            Form form,
            List<String> errors) {

        Map<String, JsonNode> schemaFields = extractSchemaFields(form.getSchema());
        UUID formOrgId = form.getOrganization().getId();

        for (WorkflowNodeDef node : nodes) {
            if (node.type() == WorkflowNodeType.REVIEWER) {
                validateReviewerConfig(node, formOrgId, errors);
            } else if (node.type() == WorkflowNodeType.CONDITION) {
                validateConditionConfig(node, schemaFields, errors);
            }
        }
    }

    private void validateReviewerConfig(WorkflowNodeDef node, UUID formOrgId, List<String> errors) {
        JsonNode config = node.config();
        if (config == null || !config.isObject() || !config.hasNonNull("reviewerId")
                || !config.get("reviewerId").isString() || config.get("reviewerId").asString().isBlank()) {
            errors.add("REVIEWER node '" + node.id() + "' must define 'config.reviewerId'");
            return;
        }

        UUID reviewerId;
        try {
            reviewerId = UUID.fromString(config.get("reviewerId").asString().trim());
        } catch (IllegalArgumentException ex) {
            errors.add("REVIEWER node '" + node.id() + "' has invalid UUID reviewerId");
            return;
        }

        Optional<User> reviewerOpt = userRepository.findById(reviewerId);
        if (reviewerOpt.isEmpty()) {
            errors.add("REVIEWER node '" + node.id() + "' references unknown reviewer: " + reviewerId);
            return;
        }

        User reviewer = reviewerOpt.get();
        if (reviewer.getRole() != UserRole.REVIEWER) {
            errors.add("User referenced by REVIEWER node '" + node.id() + "' does not have REVIEWER role");
        }
        if (reviewer.getOrganization() == null || !reviewer.getOrganization().getId().equals(formOrgId)) {
            errors.add("Reviewer referenced by REVIEWER node '" + node.id() + "' does not belong to the form's organization");
        }
    }

    private void validateConditionConfig(
            WorkflowNodeDef node,
            Map<String, JsonNode> schemaFields,
            List<String> errors) {

        JsonNode config = node.config();
        if (config == null || !config.isObject()) {
            errors.add("CONDITION node '" + node.id() + "' must define a 'config' object");
            return;
        }

        String fieldId = getStringField(config, "fieldId");
        if (fieldId == null) {
            errors.add("CONDITION node '" + node.id() + "' must define 'config.fieldId'");
            return;
        }

        JsonNode schemaField = schemaFields.get(fieldId);
        if (schemaField == null) {
            errors.add("CONDITION node '" + node.id() + "' references unknown form fieldId: " + fieldId);
            return;
        }

        String rawOperator = getStringField(config, "operator");
        if (rawOperator == null) {
            errors.add("CONDITION node '" + node.id() + "' must define 'config.operator'");
            return;
        }

        WorkflowConditionOperator operator;
        try {
            operator = WorkflowConditionOperator.valueOf(rawOperator.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            errors.add("CONDITION node '" + node.id() + "' uses unsupported operator: " + rawOperator);
            return;
        }

        String fieldType = schemaField.get("type").asString().trim().toLowerCase(Locale.ROOT);
        Set<WorkflowConditionOperator> allowedOperators = allowedOperatorsForField(fieldType, schemaField);
        if (!allowedOperators.contains(operator)) {
            errors.add("Operator '" + operator + "' is not valid for field '" + fieldId + "' of type '" + fieldType + "'");
            return;
        }

        if (operator == WorkflowConditionOperator.IS_EMPTY || operator == WorkflowConditionOperator.IS_NOT_EMPTY) {
            return;
        }

        JsonNode valueNode = config.get("value");
        if (valueNode == null || valueNode.isNull()) {
            errors.add("CONDITION node '" + node.id() + "' requires a comparison 'config.value' for operator " + operator);
            return;
        }

        validateConditionValue(node.id(), fieldId, fieldType, operator, schemaField, valueNode, errors);
    }

    private void validateConditionValue(
            String nodeId,
            String fieldId,
            String fieldType,
            WorkflowConditionOperator operator,
            JsonNode schemaField,
            JsonNode valueNode,
            List<String> errors) {

        switch (fieldType) {
            case "number" -> {
                if (!valueNode.isNumber()) {
                    errors.add("CONDITION node '" + nodeId + "' requires a numeric 'value' for number field '" + fieldId + "'");
                } else {
                    try {
                        valueNode.decimalValue();
                    } catch (RuntimeException ex) {
                        errors.add("CONDITION node '" + nodeId + "' has invalid numeric comparison value");
                    }
                }
            }
            case "date" -> {
                if (!valueNode.isString()) {
                    errors.add("CONDITION node '" + nodeId + "' requires a YYYY-MM-DD string 'value' for date field '" + fieldId + "'");
                } else {
                    try {
                        LocalDate.parse(valueNode.asString().trim());
                    } catch (DateTimeParseException ex) {
                        errors.add("CONDITION node '" + nodeId + "' has invalid date 'value' (expected YYYY-MM-DD)");
                    }
                }
            }
            case "datetime" -> {
                if (!valueNode.isString() || parseDateTimeInstant(valueNode.asString().trim()) == null) {
                    errors.add("CONDITION node '" + nodeId + "' requires a valid ISO datetime 'value' for datetime field '" + fieldId + "'");
                }
            }
            case "checkbox" -> {
                JsonNode options = schemaField.get("options");
                if (options != null && options.isArray() && !options.isEmpty()) {
                    validateOptionComparisonValue(nodeId, fieldId, options, valueNode, errors);
                } else if (!valueNode.isBoolean()) {
                    errors.add("CONDITION node '" + nodeId + "' requires a boolean 'value' for boolean checkbox field '" + fieldId + "'");
                }
            }
            case "select", "multiselect" -> {
                JsonNode options = schemaField.get("options");
                if (options == null || !options.isArray() || options.isEmpty()) {
                    errors.add("Field '" + fieldId + "' in form schema has no configured options");
                } else {
                    validateOptionComparisonValue(nodeId, fieldId, options, valueNode, errors);
                }
            }
            default -> {
                if (!valueNode.isString()) {
                    errors.add("CONDITION node '" + nodeId + "' requires a string 'value' for field '" + fieldId + "'");
                } else if (operator == WorkflowConditionOperator.CONTAINS && valueNode.asString().isBlank()) {
                    errors.add("CONDITION node '" + nodeId + "' CONTAINS 'value' must not be blank");
                }
            }
        }
    }

    private void validateOptionComparisonValue(
            String nodeId,
            String fieldId,
            JsonNode optionsNode,
            JsonNode valueNode,
            List<String> errors) {

        if (!valueNode.isString() || valueNode.asString().isBlank()) {
            errors.add("CONDITION node '" + nodeId + "' requires a non-blank string option 'value' for field '" + fieldId + "'");
            return;
        }
        Set<String> allowed = FormService.extractOptionValues(fieldId, optionsNode);
        String val = valueNode.asString().trim();
        if (!allowed.contains(val)) {
            errors.add("CONDITION node '" + nodeId + "' comparison value '" + val
                    + "' is not in allowed options for field '" + fieldId + "': " + allowed);
        }
    }

    private Set<WorkflowConditionOperator> allowedOperatorsForField(String fieldType, JsonNode schemaField) {
        if ("checkbox".equals(fieldType)) {
            JsonNode options = schemaField.get("options");
            if (options != null && options.isArray() && !options.isEmpty()) {
                return EnumSet.of(
                        WorkflowConditionOperator.CONTAINS,
                        WorkflowConditionOperator.IS_EMPTY,
                        WorkflowConditionOperator.IS_NOT_EMPTY
                );
            }
            return EnumSet.of(
                    WorkflowConditionOperator.EQUALS,
                    WorkflowConditionOperator.NOT_EQUALS,
                    WorkflowConditionOperator.IS_EMPTY,
                    WorkflowConditionOperator.IS_NOT_EMPTY
            );
        }
        return OPERATORS_BY_TYPE.getOrDefault(fieldType, Set.of());
    }

    static Map<String, JsonNode> extractSchemaFields(JsonNode schema) {
        Map<String, JsonNode> map = new LinkedHashMap<>();
        if (schema == null || !schema.isObject()) {
            return map;
        }
        JsonNode fields = schema.get("fields");
        if (fields != null && fields.isArray()) {
            for (JsonNode field : fields) {
                if (field != null && field.isObject() && field.hasNonNull("id") && field.get("id").isString()) {
                    map.put(field.get("id").asString().trim(), field);
                }
            }
            return map;
        }
        JsonNode sections = schema.get("sections");
        if (sections != null && sections.isArray()) {
            for (JsonNode section : sections) {
                if (section != null && section.isObject() && section.has("fields") && section.get("fields").isArray()) {
                    for (JsonNode field : section.get("fields")) {
                        if (field != null && field.isObject() && field.hasNonNull("id") && field.get("id").isString()) {
                            map.put(field.get("id").asString().trim(), field);
                        }
                    }
                }
            }
        }
        return map;
    }

    static Instant parseDateTimeInstant(String raw) {
        try {
            return Instant.parse(raw);
        } catch (DateTimeParseException ignored) {
        }
        try {
            return OffsetDateTime.parse(raw).toInstant();
        } catch (DateTimeParseException ignored) {
        }
        try {
            return LocalDateTime.parse(raw).toInstant(java.time.ZoneOffset.UTC);
        } catch (DateTimeParseException ignored) {
            return null;
        }
    }

    private static String getStringField(JsonNode node, String fieldName) {
        if (node == null || !node.hasNonNull(fieldName) || !node.get(fieldName).isString()) {
            return null;
        }
        String trimmed = node.get(fieldName).asString().trim();
        return trimmed.isBlank() ? null : trimmed;
    }

    public record WorkflowNodeDef(String id, WorkflowNodeType type, JsonNode config) {}

    public record WorkflowEdgeDef(String id, String source, String target, String branch) {}

    public record ParsedGraph(
            String startNodeId,
            Map<String, WorkflowNodeDef> nodesById,
            Map<String, List<WorkflowEdgeDef>> outgoingByNode
    ) {
        public WorkflowNodeDef node(String nodeId) {
            return nodesById.get(nodeId);
        }

        public WorkflowEdgeDef singleOutgoing(String nodeId) {
            List<WorkflowEdgeDef> list = outgoingByNode.getOrDefault(nodeId, List.of());
            if (list.size() != 1) {
                throw new IllegalStateException("Expected single outgoing edge from node " + nodeId);
            }
            return list.get(0);
        }

        public WorkflowEdgeDef branchOutgoing(String nodeId, boolean result) {
            String targetBranch = result ? "TRUE" : "FALSE";
            return outgoingByNode.getOrDefault(nodeId, List.of()).stream()
                    .filter(e -> targetBranch.equals(e.branch()))
                    .findFirst()
                    .orElseThrow(() -> new IllegalStateException(
                            "Missing '" + targetBranch + "' branch edge for CONDITION node " + nodeId));
        }
    }
}
