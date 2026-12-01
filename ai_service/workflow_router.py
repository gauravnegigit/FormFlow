"""Workflow generation + submission routing, shaped for the Spring Boot backend.

generate_workflow -> body for PUT/POST workflow draft (SaveWorkflowDraftRequest):
    {"name": str, "graph": {"nodes": [{id,type,position,config}], "edges": [{id,source,target,branch?}]}}
    node types: START | REVIEWER(config.reviewerId) | CONDITION(config.fieldId/operator/value) | END
    CONDITION has exactly two edges, branch "TRUE" / "FALSE" (rules from WorkflowGraphValidator).

route_submission  -> {"assignedReviewerId": uuid|None, "category", "priority", "reasons"}
    feed assignedReviewerId to SubmissionService.assignReviewer and category to Submission.category.
"""
from datetime import date, datetime
from typing import Literal, Optional

from langchain_core.prompts import ChatPromptTemplate
from pydantic import Field

from client import _llm, invoke_structured_llm
from schemas import CamelModel, option_values, schema_fields

_CMP = {"EQUALS", "NOT_EQUALS", "GREATER_THAN", "GREATER_THAN_OR_EQUAL", "LESS_THAN", "LESS_THAN_OR_EQUAL"}


# ======================= workflow generation =======================

class Step(CamelModel):
    reviewer_id: str = Field(description="id of one reviewer from the list")
    field_id: Optional[str] = Field(None, description="Only if this review is conditional: form field id")
    operator: Optional[str] = Field(None, description="EQUALS, NOT_EQUALS, GREATER_THAN, GREATER_THAN_OR_EQUAL, "
                                    "LESS_THAN, LESS_THAN_OR_EQUAL, CONTAINS, IS_EMPTY, IS_NOT_EMPTY")
    value: Optional[str] = Field(None, description="Comparison value as text (omit for IS_EMPTY / IS_NOT_EMPTY)")


class WorkflowPlan(CamelModel):
    name: str
    steps: list[Step] = Field(description="Ordered review stages. A step with field_id/operator/value runs only when that condition is true; otherwise it is skipped.")


PLAN_PROMPT = """You design approval workflows for FormFlow.
Turn the admin's request into ordered review steps. Use ONLY the reviewer ids and form field ids provided.
Add a condition to a step only when the request says it applies to some submissions
(e.g. amount above 50000). Option fields must be compared to one of their listed values."""


def _allowed_ops(field: dict) -> set[str]:
    t, opts = field.get("type"), option_values(field)
    if t in ("number", "date", "datetime"):
        base = _CMP
    elif t == "select" or (t == "checkbox" and not opts):
        base = {"EQUALS", "NOT_EQUALS"}
    elif t == "multiselect" or t == "checkbox":
        base = {"CONTAINS"}
    else:
        base = {"EQUALS", "NOT_EQUALS", "CONTAINS"}
    return base | {"IS_EMPTY", "IS_NOT_EMPTY"}


def _condition(step: Step, fields: dict[str, dict]) -> Optional[dict]:
    """Validated CONDITION config, or None (-> reviewer becomes unconditional, never skipped)."""
    f, op = fields.get(step.field_id or ""), (step.operator or "").upper()
    if not f or op not in _allowed_ops(f):
        return None
    cfg = {"fieldId": step.field_id, "operator": op}
    if op in ("IS_EMPTY", "IS_NOT_EMPTY"):
        return cfg
    raw, t, opts = (step.value or "").strip(), f["type"], option_values(f)
    try:
        if t == "number":
            n = float(raw)
            cfg["value"] = int(n) if n.is_integer() else n
        elif t == "date":
            cfg["value"] = date.fromisoformat(raw).isoformat()
        elif t == "datetime":
            datetime.fromisoformat(raw.replace("Z", "+00:00"))
            cfg["value"] = raw
        elif t in ("select", "multiselect") or (t == "checkbox" and opts):
            if raw not in opts:
                return None
            cfg["value"] = raw
        elif t == "checkbox":
            if raw.lower() not in ("true", "false"):
                return None
            cfg["value"] = raw.lower() == "true"
        elif raw:
            cfg["value"] = raw
        else:
            return None
    except ValueError:
        return None
    return cfg


def build_graph(steps: list[Step], fields: dict[str, dict], reviewer_ids: set[str]) -> dict:
    """Linear chain START -> [CONDITION ->] REVIEWER ... -> END, valid for WorkflowGraphValidator."""
    nodes = [{"id": "start", "type": "START", "position": {"x": 0, "y": 0}}]
    edges: list[dict] = []
    tails: list[tuple[str, Optional[str]]] = [("start", None)]   # open ends waiting for the next node

    def attach(node: dict) -> None:
        nodes.append(node)
        for src, branch in tails:
            edges.append({"id": f"e{len(edges) + 1}", "source": src, "target": node["id"],
                          **({"branch": branch} if branch else {})})

    col = 1
    for i, s in enumerate([s for s in steps if s.reviewer_id in reviewer_ids], 1):
        cond, x = _condition(s, fields), 240 * col
        if cond:
            attach({"id": f"cond_{i}", "type": "CONDITION", "position": {"x": x, "y": 0}, "config": cond})
            tails = [(f"cond_{i}", "TRUE")]
            col += 1
        attach({"id": f"review_{i}", "type": "REVIEWER", "position": {"x": 240 * col, "y": 0},
                "config": {"reviewerId": s.reviewer_id}})
        tails = [(f"review_{i}", None)] + ([(f"cond_{i}", "FALSE")] if cond else [])
        col += 1
    if len(nodes) == 1:
        raise ValueError("The AI did not pick any valid reviewer; check the reviewers list and prompt.")
    attach({"id": "end", "type": "END", "position": {"x": 240 * col, "y": 0}})
    return {"nodes": nodes, "edges": edges}


def generate_workflow(prompt_text: str, form_schema: dict, reviewers: list[dict],
                      name: Optional[str] = None) -> dict:
    """reviewers: [{"id": uuid, "name", "expertise"?}] -> SaveWorkflowDraftRequest body."""
    fields = {f["id"]: f for f in schema_fields(form_schema) if f.get("id")}
    ids = {str(r["id"]) for r in reviewers}
    if not prompt_text.strip() or not fields or not ids:
        raise ValueError("prompt, a form schema with fields and at least one reviewer are required.")
    ctx = "FORM FIELDS:\n" + "\n".join(
        f"- {i} ({f.get('type')}) {f.get('label', '')}" + (f" options={option_values(f)}" if option_values(f) else "")
        for i, f in fields.items()) + "\n\nREVIEWERS:\n" + "\n".join(
        f"- {r['id']} | {r.get('name', '')} | {r.get('expertise') or ''}" for r in reviewers)
    chain = ChatPromptTemplate.from_messages(
        [("system", PLAN_PROMPT), ("human", "REQUEST:\n{req}\n\n{ctx}")]) | _llm().with_structured_output(WorkflowPlan)
    plan = invoke_structured_llm(chain, {"req": prompt_text, "ctx": ctx}, WorkflowPlan)
    return {"name": (name or plan.name or "Approval workflow").strip()[:255],
            "graph": build_graph(plan.steps, fields, ids)}


# ======================= submission routing =======================

class RoutingChoice(CamelModel):
    reviewer_id: str = Field(description="id of exactly one reviewer from the list")
    category: str = Field(description="Short category label, max 100 chars")
    priority: Literal["low", "normal", "high"] = "normal"
    reasoning: str = Field(description="1-2 sentences")


ROUTE_PROMPT = """You assign a form submission to the best reviewer. Choose ONE reviewer id from the list
using the answers, document verification, duplicate findings and the organization's guidelines
(guidelines win over your own judgement). Priority 'high' for urgent, high-value, risky or inconsistent
submissions, 'low' for low-risk or clearly invalid ones, otherwise 'normal'. Never invent ids."""


def route_submission(answers: dict, reviewers: list[dict], form_title: Optional[str] = None,
                     category: Optional[str] = None, document_text: str = "",
                     verification: Optional[dict] = None, duplicates: Optional[list] = None,
                     guidelines: str = "") -> dict:
    """reviewers: [{"id": uuid, "name", "expertise"?, "openCases"?}] (openCases drives load balancing)."""
    if not reviewers:
        return {"assignedReviewerId": None, "category": category, "priority": "normal",
                "reasons": ["No reviewers available"]}
    load = lambda r: r.get("openCases", r.get("open_cases", 0)) or 0  # noqa: E731
    ctx = (f"FORM: {form_title or 'n/a'}\nCATEGORY: {category or 'not set'}\nANSWERS: {answers}\n"
           f"VERIFICATION: {verification or 'not available'}\nDUPLICATES: {duplicates or 'none'}\n"
           f"DOCUMENT EXCERPT: {document_text[:1500] or 'none'}\nGUIDELINES: {guidelines or 'none'}\n"
           "REVIEWERS:\n" + "\n".join(f"- {r['id']} | {r.get('name', '')} | {r.get('expertise') or ''} | "
                                      f"open cases: {load(r)}" for r in reviewers))
    reasons: list[str] = []
    try:
        choice = (ChatPromptTemplate.from_messages([("system", ROUTE_PROMPT), ("human", "{c}")])
                  | _llm().with_structured_output(RoutingChoice)).invoke({"c": ctx})
        rid, priority, cat = choice.reviewer_id, choice.priority, category or choice.category
        reasons.append(choice.reasoning)
    except Exception as e:  # never block a submission because the LLM failed
        rid, priority, cat = "", "normal", category
        reasons.append(f"AI routing failed ({type(e).__name__}); used workload fallback")
    if rid not in {str(r["id"]) for r in reviewers}:
        rid = str(min(reviewers, key=load)["id"])
        reasons.append("Assigned to the reviewer with the fewest open cases")
    return {"assignedReviewerId": rid, "category": (cat or "")[:100] or None,
            "priority": priority, "reasons": reasons}