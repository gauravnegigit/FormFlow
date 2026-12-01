"""Workflow generation and submission routing for FormFlow.

Workflow generation:
- Reads the workflow instructions supplied by the admin.
- Uses only supplied reviewer IDs and form field IDs.
- Produces a backend-compatible workflow graph.
- Returns a draft for admin review; never approves or executes it.

The Java backend remains responsible for saving, authorization,
admin verification, and approval.
"""

from datetime import date, datetime
from typing import Literal, Optional

from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field, ValidationError

from client import _llm
from schemas import CamelModel, option_values, schema_fields


_CMP = {
    "EQUALS",
    "NOT_EQUALS",
    "GREATER_THAN",
    "GREATER_THAN_OR_EQUAL",
    "LESS_THAN",
    "LESS_THAN_OR_EQUAL",
}


def invoke_structured_llm(
    chain,
    variables: dict,
    model: type[BaseModel],
    retries: int = 2,
):
    """Invoke a structured-output chain and return a validated ``model``.

    Retries on transient failures or empty/invalid output (LLMs sometimes
    return None or a dict that fails validation).
    """
    last_error: Optional[Exception] = None

    for _ in range(retries + 1):
        try:
            result = chain.invoke(variables)

            if isinstance(result, model):
                return result
            if isinstance(result, dict):
                return model.model_validate(result)

            raise ValueError("The AI returned no structured output.")
        except (ValidationError, ValueError) as exc:
            last_error = exc
        except Exception as exc:  # network / provider errors
            last_error = exc

    raise ValueError(
        f"AI failed to produce a valid {model.__name__}: {last_error}"
    ) from last_error

_OP_ALIASES = {
    "=": "EQUALS", "==": "EQUALS", "EQ": "EQUALS", "IS": "EQUALS",
    "EQUAL": "EQUALS", "EQUAL_TO": "EQUALS",
    "!=": "NOT_EQUALS", "<>": "NOT_EQUALS", "NE": "NOT_EQUALS",
    "NOT_EQUAL": "NOT_EQUALS", "NOT_EQUAL_TO": "NOT_EQUALS",
    ">": "GREATER_THAN", "GT": "GREATER_THAN", "ABOVE": "GREATER_THAN",
    "MORE_THAN": "GREATER_THAN",
    ">=": "GREATER_THAN_OR_EQUAL", "GTE": "GREATER_THAN_OR_EQUAL",
    "GE": "GREATER_THAN_OR_EQUAL",
    "<": "LESS_THAN", "LT": "LESS_THAN", "BELOW": "LESS_THAN",
    "<=": "LESS_THAN_OR_EQUAL", "LTE": "LESS_THAN_OR_EQUAL",
    "LE": "LESS_THAN_OR_EQUAL",
    "INCLUDES": "CONTAINS", "HAS": "CONTAINS",
    "EMPTY": "IS_EMPTY", "NOT_EMPTY": "IS_NOT_EMPTY",
}


def _normalize_operator(raw: str) -> str:
    key = raw.strip().upper().replace(" ", "_").replace("-", "_")
    return _OP_ALIASES.get(key, key)


# ============================================================
# WORKFLOW GENERATION
# ============================================================

class Step(CamelModel):
    reviewer_id: str = Field(
        description="ID of one reviewer from the supplied reviewer list."
    )
    field_id: Optional[str] = Field(
        None,
        description="Form field ID if this reviewer stage is conditional."
    )
    operator: Optional[str] = Field(
        None,
        description="Condition operator."
    )
    value: Optional[str] = Field(
        None,
        description="Condition value. Omit for IS_EMPTY and IS_NOT_EMPTY."
    )


class WorkflowPlan(CamelModel):
    name: str = Field(description="Short descriptive workflow name.")
    steps: list[Step] = Field(
        description="Ordered reviewer stages for the approval workflow."
    )


PLAN_PROMPT = """
You are FormFlow's workflow-generation assistant.

Your task is to convert the administrator's workflow instructions
into an ordered approval workflow.

RULES:
1. Follow the administrator's request carefully.
2. Use ONLY reviewer IDs provided in the context.
3. Use ONLY form field IDs provided in the context.
4. Preserve the requested order of approval stages.
5. Add a condition only when the administrator explicitly requests it.
6. For option fields, use only the available option values.
7. Never invent reviewers, fields, IDs, or option values.
   For operator use ONLY these exact names (never symbols like > or =):
   EQUALS, NOT_EQUALS, GREATER_THAN, GREATER_THAN_OR_EQUAL,
   LESS_THAN, LESS_THAN_OR_EQUAL, CONTAINS, IS_EMPTY, IS_NOT_EMPTY.
   Operator rules by field type: number/date/datetime -> comparison
   operators; select and checkbox without options -> EQUALS/NOT_EQUALS;
   multiselect and checkbox with options -> CONTAINS; text/textarea/
   email/phone/url -> EQUALS/NOT_EQUALS/CONTAINS. Never use CONTAINS
   on number, date or select fields.
8. Do not approve, publish, or execute the workflow.
9. Return only the structured workflow plan.
"""


def _allowed_ops(field: dict) -> set[str]:
    field_type = field.get("type")
    options = option_values(field)

    if field_type in ("number", "date", "datetime"):
        operators = _CMP
    elif field_type == "select" or (
        field_type == "checkbox" and not options
    ):
        operators = {"EQUALS", "NOT_EQUALS"}
    elif field_type == "multiselect" or field_type == "checkbox":
        operators = {"CONTAINS"}
    else:
        operators = {"EQUALS", "NOT_EQUALS", "CONTAINS"}

    return operators | {"IS_EMPTY", "IS_NOT_EMPTY"}


def _condition(step: Step, fields: dict[str, dict]) -> Optional[dict]:
    """Build and validate a CONDITION node configuration."""

    # No condition requested: this reviewer stage is unconditional.
    if not step.field_id and not step.operator:
        if step.value is not None:
            raise ValueError("A condition value was provided without a field/operator.")
        return None

    # Partial conditions are invalid; do not silently remove them.
    if not step.field_id or not step.operator:
        raise ValueError("Conditional reviewer stages require both field_id and operator.")

    field = fields.get(step.field_id)

    if not field:
        raise ValueError(f"Unknown form field ID: {step.field_id}")

    operator = _normalize_operator(step.operator)

    allowed = _allowed_ops(field)

    # The LLM often picks a near-miss operator; map it to the equivalent
    # one this field type supports instead of failing.
    if operator not in allowed:
        if (
            operator == "CONTAINS"
            and "EQUALS" in allowed
            and field.get("type") in ("select", "checkbox")
        ):
            operator = "EQUALS"      # select/checkbox: "contains X" == "is X"
        elif operator == "EQUALS" and "CONTAINS" in allowed:
            operator = "CONTAINS"    # multiselect: "is X" == "includes X"

    if operator not in allowed:
        raise ValueError(
            f"Operator {operator} is not supported for field {step.field_id}."
        )

    config = {
        "fieldId": step.field_id,
        "operator": operator,
    }

    if operator in ("IS_EMPTY", "IS_NOT_EMPTY"):
        if step.value not in (None, ""):
            raise ValueError(f"{operator} must not contain a comparison value.")
        return config

    raw = (step.value or "").strip()
    field_type = field.get("type")
    options = option_values(field)

    if not raw:
        raise ValueError(
            f"Condition value is required for operator {operator}."
        )

    try:
        if field_type == "number":
            number = float(raw)
            config["value"] = (
                int(number) if number.is_integer() else number
            )

        elif field_type == "date":
            config["value"] = date.fromisoformat(raw).isoformat()

        elif field_type == "datetime":
            datetime.fromisoformat(raw.replace("Z", "+00:00"))
            config["value"] = raw

        elif field_type in ("select", "multiselect") or (
            field_type == "checkbox" and options
        ):
            if raw not in options:
                raise ValueError(
                    f"'{raw}' is not a valid option for field {step.field_id}."
                )
            config["value"] = raw

        elif field_type == "checkbox":
            if raw.lower() not in ("true", "false"):
                raise ValueError("Checkbox conditions must use true or false.")
            config["value"] = raw.lower() == "true"

        else:
            config["value"] = raw

    except ValueError as exc:
        # Keep our own descriptive messages; wrap only parser errors.
        if str(exc).startswith(("'", "Checkbox")):
            raise
        raise ValueError(
            f"Invalid condition value '{raw}' for field {step.field_id}."
        ) from exc

    return config


def build_graph(
    steps: list[Step],
    fields: dict[str, dict],
    reviewer_ids: set[str],
) -> dict:
    """
    Build a graph compatible with the Java WorkflowGraphValidator.

    START -> CONDITION? -> REVIEWER -> ... -> END

    A CONDITION has exactly two outgoing edges:
    TRUE  -> its REVIEWER
    FALSE -> the next workflow stage.
    """

    if not steps:
        raise ValueError("The generated workflow contains no reviewer stages.")

    nodes = [
        {
            "id": "start",
            "type": "START",
            "position": {"x": 0, "y": 0},
        }
    ]

    edges = []
    tails = [("start", None)]
    column = 1

    for index, step in enumerate(steps, start=1):

        if step.reviewer_id not in reviewer_ids:
            raise ValueError(
                f"AI selected an unknown reviewer ID: {step.reviewer_id}"
            )

        condition = _condition(step, fields)

        # Add condition node when required.
        if condition:
            condition_id = f"cond_{index}"

            condition_node = {
                "id": condition_id,
                "type": "CONDITION",
                "position": {"x": 240 * column, "y": 0},
                "config": condition,
            }

            nodes.append(condition_node)

            for source, branch in tails:
                edge = {
                    "id": f"e{len(edges) + 1}",
                    "source": source,
                    "target": condition_id,
                }
                if branch:
                    edge["branch"] = branch
                edges.append(edge)

            # The next reviewer is reached only through TRUE.
            tails = [(condition_id, "TRUE")]
            column += 1

        reviewer_id = f"review_{index}"

        reviewer_node = {
            "id": reviewer_id,
            "type": "REVIEWER",
            "position": {"x": 240 * column, "y": 0},
            "config": {
                "reviewerId": step.reviewer_id,
            },
        }

        nodes.append(reviewer_node)

        for source, branch in tails:
            edge = {
                "id": f"e{len(edges) + 1}",
                "source": source,
                "target": reviewer_id,
            }
            if branch:
                edge["branch"] = branch
            edges.append(edge)

        # FALSE skips this reviewer and continues to the next stage.
        tails = [(reviewer_id, None)]

        if condition:
            tails.append((f"cond_{index}", "FALSE"))

        column += 1

    # Final END node receives every remaining path.
    end_node = {
        "id": "end",
        "type": "END",
        "position": {"x": 240 * column, "y": 0},
    }

    nodes.append(end_node)

    for source, branch in tails:
        edge = {
            "id": f"e{len(edges) + 1}",
            "source": source,
            "target": "end",
        }
        if branch:
            edge["branch"] = branch
        edges.append(edge)

    return {
        "nodes": nodes,
        "edges": edges,
    }


def generate_workflow(
    prompt_text: str,
    form_schema: dict,
    reviewers: list[dict],
    name: Optional[str] = None,
) -> dict:
    """
    Generate a workflow draft from the admin's prompt.

    Expected reviewers:
        [{"id": "...", "name": "...", "expertise": "..."}]

    Returns:
        {
            "name": "...",
            "graph": {
                "nodes": [...],
                "edges": [...]
            }
        }

    This function does not save, approve, or execute workflows.
    """

    if not prompt_text or not prompt_text.strip():
        raise ValueError("Administrator workflow prompt is required.")

    fields = {
        str(field["id"]): field
        for field in schema_fields(form_schema)
        if field.get("id")
    }

    if not fields:
        raise ValueError("The form must contain at least one field.")

    if not reviewers:
        raise ValueError("At least one reviewer is required.")

    reviewer_ids = {
        str(reviewer["id"])
        for reviewer in reviewers
        if reviewer.get("id")
    }

    if not reviewer_ids:
        raise ValueError("No valid reviewer IDs were provided.")

    if len(reviewer_ids) != len(reviewers):
        raise ValueError("Every reviewer must have a valid, unique ID.")

    context = (
        "FORM FIELDS:\n"
        + "\n".join(
            f"- {field_id} | {field.get('type')} | "
            f"{field.get('label', '')} | "
            f"options={option_values(field)}"
            for field_id, field in fields.items()
        )
        + "\n\nAVAILABLE REVIEWERS:\n"
        + "\n".join(
            f"- {reviewer['id']} | "
            f"{reviewer.get('name', '')} | "
            f"{reviewer.get('expertise') or ''}"
            for reviewer in reviewers
        )
    )

    chain = (
        ChatPromptTemplate.from_messages([
            ("system", PLAN_PROMPT),
            (
                "human",
                "ADMINISTRATOR'S WORKFLOW INSTRUCTIONS:\n{request}\n\n"
                "AVAILABLE FORM AND REVIEWER CONTEXT:\n{context}",
            ),
        ])
        | _llm().with_structured_output(WorkflowPlan)
    )

    plan = invoke_structured_llm(
        chain,
        {
            "request": prompt_text,
            "context": context,
        },
        WorkflowPlan,
    )

    graph = build_graph(
        plan.steps,
        fields,
        reviewer_ids,
    )

    workflow_name = (name or plan.name or "Approval workflow").strip()

    if not workflow_name:
        workflow_name = "Approval workflow"

    return {
        "name": workflow_name[:255],
        "graph": graph,
    }


# ============================================================
# SUBMISSION ROUTING - EXISTING FUNCTIONALITY
# ============================================================

class RoutingChoice(CamelModel):
    reviewer_id: str = Field(
        description="ID of exactly one reviewer from the supplied list."
    )
    category: str = Field(description="Short category label.")
    priority: Literal["low", "normal", "high"] = "normal"
    reasoning: str = Field(description="Brief explanation.")


ROUTE_PROMPT = """
You assign a form submission to the best reviewer.

Choose ONE reviewer ID from the supplied list using the answers,
document verification, duplicate findings and organizational guidelines.

Never invent reviewer IDs.
"""


def route_submission(
    answers: dict,
    reviewers: list[dict],
    form_title: Optional[str] = None,
    category: Optional[str] = None,
    document_text: str = "",
    verification: Optional[dict] = None,
    duplicates: Optional[list] = None,
    guidelines: str = "",
) -> dict:

    if not reviewers:
        return {
            "assignedReviewerId": None,
            "category": category,
            "priority": "normal",
            "reasons": ["No reviewers available"],
        }

    def load(reviewer):
        return reviewer.get(
            "openCases",
            reviewer.get("open_cases", 0),
        ) or 0

    context = (
        f"FORM: {form_title or 'n/a'}\n"
        f"CATEGORY: {category or 'not set'}\n"
        f"ANSWERS: {answers}\n"
        f"VERIFICATION: {verification or 'not available'}\n"
        f"DUPLICATES: {duplicates or 'none'}\n"
        f"DOCUMENT: {document_text[:1500] or 'none'}\n"
        f"GUIDELINES: {guidelines or 'none'}\n"
        "REVIEWERS:\n"
        + "\n".join(
            f"- {r['id']} | {r.get('name', '')} | "
            f"{r.get('expertise') or ''} | open cases: {load(r)}"
            for r in reviewers
        )
    )

    reasons = []

    try:
        chain = (
            ChatPromptTemplate.from_messages([
                ("system", ROUTE_PROMPT),
                ("human", "{context}"),
            ])
            | _llm().with_structured_output(RoutingChoice)
        )

        choice = invoke_structured_llm(
            chain,
            {"context": context},
            RoutingChoice,
        )

        reviewer_id = choice.reviewer_id
        priority = choice.priority
        result_category = category or choice.category

        reasons.append(choice.reasoning)

    except Exception as exc:
        reviewer_id = ""
        priority = "normal"
        result_category = category

        reasons.append(
            f"AI routing failed ({type(exc).__name__}); "
            "used workload fallback."
        )

    valid_ids = {str(r["id"]) for r in reviewers}

    if reviewer_id not in valid_ids:
        reviewer_id = str(min(reviewers, key=load)["id"])
        reasons.append(
            "Assigned to reviewer with the fewest open cases."
        )

    return {
        "assignedReviewerId": reviewer_id,
        "category": (result_category or "")[:100] or None,
        "priority": priority,
        "reasons": reasons,
    }