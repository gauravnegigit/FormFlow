"""Shared helpers so every AI-service payload matches the Spring Boot backend.

The backend (Java records + Jackson) speaks camelCase JSON, so every model that is
returned to it inherits ``CamelModel`` and is serialised with ``to_json``.
Inputs accept BOTH camelCase and snake_case, so either side can call us.
"""
from typing import Any

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


def to_json(model: BaseModel) -> dict[str, Any]:
    """camelCase, JSON-safe dict ready to be returned to the backend."""
    return model.model_dump(mode="json", by_alias=True)


# ---------- form-schema helpers (mirror FormService / WorkflowGraphValidator) ----------

# Must stay in sync with FormService.SUPPORTED_FIELD_TYPES in the backend.
BACKEND_FIELD_TYPES = (
    "text", "textarea", "number", "email", "phone", "date",
    "datetime", "url", "checkbox", "select", "multiselect",
)


def schema_fields(schema: dict | None) -> list[dict]:
    """Return the flat ``fields`` list of a backend form schema (supporting flat or sectioned)."""
    if not isinstance(schema, dict):
        return []
    fields = schema.get("fields")
    if isinstance(fields, list):
        return [f for f in fields if isinstance(f, dict)]
    sections = schema.get("sections")
    if isinstance(sections, list):
        out: list[dict] = []
        for sec in sections:
            if isinstance(sec, dict) and isinstance(sec.get("fields"), list):
                out.extend(f for f in sec["fields"] if isinstance(f, dict))
        return out
    return []


def option_values(field: dict) -> list[str]:
    """Option values of a select/multiselect/checkbox field.
    Backend accepts plain strings or {"label","value"} objects."""
    out = []
    for o in field.get("options") or []:
        if isinstance(o, str):
            out.append(o.strip())
        elif isinstance(o, dict) and isinstance(o.get("value"), str):
            out.append(o["value"].strip())
    return out