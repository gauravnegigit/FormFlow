import json
import os
import shutil
import tempfile
from typing import Any, Optional
from fastapi import FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import AliasChoices, Field

from document_processor import extract_text
from document_verifier import verify_document
from duplicate_detector import find_duplicates, file_hash
from form_generator import FormGenerationRequest, form_to_json, generate_form
from report_generator import generate_report
from schemas import CamelModel, schema_fields, to_json
from workflow_router import generate_workflow, route_submission

app = FastAPI(title="FormFlow AI Service")
API_KEY = os.getenv("AI_SERVICE_KEY", "change-me")


def auth(key: Optional[str]) -> None:
    if key != API_KEY:
        raise HTTPException(status_code=401, detail="Invalid API key")


SCHEMA = Field(None, validation_alias=AliasChoices("formSchema", "form_schema", "schema"))

class DuplicateCheckRequest(CamelModel):
    submission: dict[str, Any]
    existing: list[dict[str, Any]] = Field(default_factory=list)
    identifier_fields: Optional[list[str]] = None
    fuzzy_fields: Optional[list[str]] = None
    form_schema: Optional[dict[str, Any]] = SCHEMA
    threshold: float = 0.8


class RouteSubmissionRequest(CamelModel):
    form_title: Optional[str] = None
    answers: dict[str, Any]
    category: Optional[str] = None
    reviewers: list[dict[str, Any]]
    document_text: str = ""
    verification: Optional[dict[str, Any]] = None
    duplicates: Optional[list[Any]] = None
    guidelines: str = ""


class GenerateWorkflowRequest(CamelModel):
    prompt: str
    form_schema: dict[str, Any] = Field(..., validation_alias=AliasChoices("formSchema", "form_schema", "schema"))
    reviewers: list[dict[str, Any]]
    name: Optional[str] = None


class GenerateReportRequest(CamelModel):
    submissions: list[dict[str, Any]]
    form_title: str = "All forms"
    period: str = "All time"


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/ai/generate-form")
def gen_form(req: FormGenerationRequest, x_api_key: Optional[str] = Header(None)) -> dict[str, Any]:
    auth(x_api_key)
    try:
        return form_to_json(generate_form(req))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/ai/verify-document")
async def verify(
    file: UploadFile = File(...),
    document_type: str = Form(...),
    form_data: Optional[str] = Form(None),        # backend submitted answers
    x_api_key: Optional[str] = Header(None),
) -> dict[str, Any]:
    auth(x_api_key)
    if form_data is None:
        raise HTTPException(status_code=400, detail="Either 'answers' or 'form_data' JSON string is required")

    try:
        form_data = json.loads(form_data)
        expected_fields = [
            f"{section}.{field}"
            for section, fields in form_data.items()
            for field in fields
        ]

    except json.JSONDecodeError as e:
        raise HTTPException(status_code=400, detail=f"Invalid JSON payload: {e}")

    suffix = os.path.splitext(file.filename or "")[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(file.file, tmp)
        path = tmp.name

    try:
        text = extract_text(path)
        result = verify_document(
            form_data=form_data,
            document_text=text,
            document_type=document_type,
            expected_fields=expected_fields,
        )
        return {**to_json(result), "fileHash": file_hash(path)}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    finally:
        if os.path.exists(path):
            os.remove(path)


@app.post("/ai/detect-duplicates")
def detect_duplicates(req: DuplicateCheckRequest, x_api_key: Optional[str] = Header(None)):
    auth(x_api_key)
    res = find_duplicates(
        new=req.submission,
        existing=req.existing,
        identifier_fields=req.identifier_fields,
        fuzzy_fields=req.fuzzy_fields,
        threshold=req.threshold,
    )
    return res


@app.post("/ai/route-submission")
def route(req: RouteSubmissionRequest, x_api_key: Optional[str] = Header(None)) -> dict[str, Any]:
    auth(x_api_key)
    return route_submission(**req.model_dump())


@app.post("/ai/generate-workflow")
def gen_workflow(req: GenerateWorkflowRequest, x_api_key: Optional[str] = Header(None)) -> dict[str, Any]:
    auth(x_api_key)
    try:
        return generate_workflow(req.prompt, req.form_schema, req.reviewers, req.name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/ai/generate-report")
def gen_report(req: GenerateReportRequest, x_api_key: Optional[str] = Header(None)) -> dict[str, Any]:
    auth(x_api_key)
    try:
        return to_json(generate_report(req.submissions, req.form_title, req.period))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))