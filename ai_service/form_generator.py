import re
from typing import Literal

from langchain_core.prompts import ChatPromptTemplate
from pydantic import BaseModel, Field, field_validator, model_validator

from client import (
    AIServiceError,
    AIServiceRateLimitError,
    AIServiceTimeoutError,
    AIServiceUpstreamError,
    AIUpstreamBadRequestError,
    EmptyLLMResponseError,
    MalformedLLMOutputError,
    _llm,
    invoke_structured_llm,
)

MAX_PROMPT_LENGTH = 2000

# Matches FormFlow Java FormService.SUPPORTED_FIELD_TYPES (excluding 'file' until backend upload exists)
SUPPORTED_FIELD_TYPES = (
    "text",
    "textarea",
    "number",
    "email",
    "phone",
    "date",
    "datetime",
    "url",
    "checkbox",
    "select",
    "multiselect",
)

SupportedFieldType = Literal[
    "text",
    "textarea",
    "number",
    "email",
    "phone",
    "date",
    "datetime",
    "url",
    "checkbox",
    "select",
    "multiselect",
]


class FieldOption(BaseModel):
    label: str
    value: str

    @field_validator("label", "value")
    @classmethod
    def require_non_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Option label and value must be non-blank.")
        return cleaned


class FormField(BaseModel):
    id: str
    type: SupportedFieldType
    label: str
    required: bool = False
    options: list[FieldOption] = Field(default_factory=list)

    @field_validator("id")
    @classmethod
    def normalize_id(cls, v: str) -> str:
        cleaned = re.sub(r"[^a-zA-Z0-9_]+", "_", v.strip().lower()).strip("_")
        if not cleaned:
            raise ValueError("Field id must contain alphanumeric characters.")
        return cleaned[:64]

    @field_validator("label")
    @classmethod
    def require_label(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field label must be non-blank.")
        return cleaned[:255]

    @model_validator(mode="after")
    def validate_options_for_type(self) -> "FormField":
        if self.type in ("select", "multiselect"):
            if not self.options:
                raise ValueError(f"Field '{self.id}' of type '{self.type}' requires non-empty options.")
            seen_values: set[str] = set()
            for opt in self.options:
                if opt.value in seen_values:
                    raise ValueError(f"Duplicate option value '{opt.value}' in field '{self.id}'.")
                seen_values.add(opt.value)
        elif self.type != "checkbox":
            self.options = []
        return self


class FormDefinition(BaseModel):
    title: str
    description: str = ""
    fields: list[FormField] = Field(min_length=1)

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Form title must be non-blank.")
        return cleaned[:255]

    @field_validator("fields")
    @classmethod
    def ensure_unique_field_ids(cls, fields: list[FormField]) -> list[FormField]:
        seen: dict[str, int] = {}
        for field in fields:
            base_id = field.id
            if base_id in seen:
                seen[base_id] += 1
                field.id = f"{base_id}_{seen[base_id]}"
            else:
                seen[base_id] = 1
        return fields


SYSTEM_PROMPT = """You are an expert dynamic form designer for FormFlow.

Generate an organization-independent DRAFT form schema compatible with FormFlow.

STRICT RULES:
1. Return a flat list of fields under `fields` (do NOT group into sections).
2. Each field MUST have:
   - `id`: unique snake_case identifier (e.g. `full_name`, `cgpa`)
   - `type`: ONLY one of: text, textarea, number, email, phone, date, datetime, url, checkbox, select, multiselect
   - `label`: clear human-readable label
   - `required`: boolean
   - `options`: non-empty list of `{{ "label": "...", "value": "..." }}` ONLY for `select` and `multiselect` (or optional for multi-option `checkbox`). Leave `options` empty for all other types.
3. NEVER generate `file` or `radio` field types.
4. Keep the form concise and relevant to the user's prompt.
5. Do not fabricate organization policies or sensitive personal data.
"""

def validate_prompt(requirements: str) -> str:
    if not isinstance(requirements, str) or not requirements.strip():
        raise ValueError("Form requirements prompt cannot be empty.")
    cleaned = requirements.strip()
    if len(cleaned) > MAX_PROMPT_LENGTH:
        raise ValueError(f"Form requirements prompt cannot exceed {MAX_PROMPT_LENGTH} characters.")
    return cleaned


def generate_form(
    requirements: str,
    organization_context: str | None = None,
    locale: str = "en",
) -> FormDefinition:
    if hasattr(requirements, "prompt"):
        organization_context = getattr(requirements, "organization_context", organization_context)
        locale = getattr(requirements, "locale", locale)
        requirements = requirements.prompt

    cleaned_prompt = validate_prompt(requirements)

    llm = _llm()
    form_llm = llm.with_structured_output(FormDefinition)
    prompt = ChatPromptTemplate.from_messages([
        ("system", SYSTEM_PROMPT),
        (
            "human",
            "Create a form draft based on these requirements:\n{requirements}\n\n"
            "ORGANIZATION CONTEXT:\n{organization_context}\n\n"
            "LANGUAGE:\n{locale}",
        ),
    ])
    chain = prompt | form_llm
    return invoke_structured_llm(
        chain,
        {
            "requirements": cleaned_prompt,
            "organization_context": (organization_context or "Not provided").strip()[:500],
            "locale": (locale or "en").strip()[:20],
        },
        FormDefinition,
    )

def form_to_json(form: FormDefinition) -> dict:
    fields_payload = []
    for f in form.fields:
        item = {
            "id": f.id,
            "type": f.type,
            "label": f.label,
            "required": f.required,
        }
        if f.options:
            item["options"] = [opt.model_dump() for opt in f.options]
        fields_payload.append(item)

    return {
        "title": form.title,
        "description": form.description,
        "fields": fields_payload,
    }
