from contextlib import asynccontextmanager
import hmac
import json
import logging
import os
import shutil
import tempfile
from typing import Any, Optional

import groq
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from pydantic import AliasChoices, Field

from client import load_and_validate_config
from document_processor import extract_text
from document_verifier import flatten_form_data, verify_document
from duplicate_detector import file_hash, find_duplicates
from form_generator import (
    AIServiceRateLimitError,
    AIServiceTimeoutError,
    AIServiceUpstreamError,
    AIUpstreamBadRequestError,
    EmptyLLMResponseError,
    MAX_PROMPT_LENGTH,
    MalformedLLMOutputError,
    form_to_json,
    generate_form,
)
from report_generator import generate_report
from schemas import CamelModel, to_json
from workflow_router import generate_workflow, route_submission

logger = logging.getLogger("formflow.ai_service")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_and_validate_config()
    logger.info("FormFlow AI Service configuration validated.")
    yield


app = FastAPI(title="FormFlow AI Service", lifespan=lifespan)


def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    cfg = load_and_validate_config()
    if not x_api_key or not hmac.compare_digest(x_api_key, cfg.ai_service_key):
        raise HTTPException(status_code=401, detail="Invalid or missing API key")


def _raise_http_for_ai_error(ex: Exception) -> None:
    if isinstance(ex, (ValueError, AIUpstreamBadRequestError)):
        raise HTTPException(status_code=400, detail=str(ex)) from ex
    if isinstance(ex, (AIServiceRateLimitError, groq.RateLimitError)):
        raise HTTPException(status_code=429, detail="Groq rate limit exceeded. Please retry later.") from ex
    if isinstance(ex, (AIServiceTimeoutError, groq.APITimeoutError)):
        raise HTTPException(status_code=504, detail="Groq request timed out.") from ex
    if isinstance(ex, groq.BadRequestError):
        raise HTTPException(status_code=400, detail="Invalid request rejected by Groq.") from ex
    if isinstance(
        ex,
        (
            EmptyLLMResponseError,
            MalformedLLMOutputError,
            AIServiceUpstreamError,
            groq.GroqError,
        ),
    ):
        raise HTTPException(status_code=502, detail=str(ex)) from ex
    raise ex


SCHEMA = Field(None, validation_alias=AliasChoices("formSchema", "form_schema", "schema"))


class FormReq(CamelModel):
    prompt: str = Field(..., min_length=1, max_length=MAX_PROMPT_LENGTH)
    organization_context: Optional[str] = None
    locale: str = "en"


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
    prompt: str = Field(..., min_length=1, max_length=MAX_PROMPT_LENGTH)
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


class GenerateReportRequest(CamelModel):
    submissions: list[dict[str, Any]]
    form_title: str = "All forms"
    period: str = "All time"


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/ai/generate-form")
def gen_form(req: FormReq, _auth: None = Depends(require_api_key)) -> dict[str, Any]:
    try:
        definition = generate_form(
            req.prompt,
            organization_context=req.organization_context,
            locale=req.locale,
        )
        return form_to_json(definition)
    except Exception as ex:
        _raise_http_for_ai_error(ex)


@app.post("/ai/verify-document")
async def verify(
    file: UploadFile = File(...),
    document_type: str = Form(...),
    form_data: str = Form(...),
    expected_fields: Optional[str] = Form(None),
    _auth: None = Depends(require_api_key),
) -> dict[str, Any]:
    try:
        parsed_form_data = json.loads(form_data)
        if not isinstance(parsed_form_data, dict):
            raise ValueError("'form_data' must be a JSON object")
        if expected_fields is not None:
            parsed_expected = json.loads(expected_fields)
            if not isinstance(parsed_expected, list):
                raise ValueError("'expected_fields' must be a JSON array")
        else:
            parsed_expected = list(flatten_form_data(parsed_form_data).keys())
    except json.JSONDecodeError as ex:
        raise HTTPException(status_code=400, detail=f"Invalid JSON payload: {ex}") from ex
    except ValueError as ex:
        raise HTTPException(status_code=400, detail=str(ex)) from ex

    suffix = os.path.splitext(file.filename or "upload.bin")[1]
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        shutil.copyfileobj(file.file, tmp)
        path = tmp.name

    try:
        text = extract_text(path)
        result = verify_document(
            form_data=parsed_form_data,
            document_text=text,
            document_type=document_type,
            expected_fields=parsed_expected,
        )
        return {**result.model_dump(mode="json"), "fileHash": file_hash(path)}
    except Exception as ex:
        _raise_http_for_ai_error(ex)
    finally:
        if os.path.exists(path):
            os.remove(path)


@app.post("/ai/detect-duplicates")
def detect_duplicates(
    req: DuplicateCheckRequest,
    _auth: None = Depends(require_api_key),
) -> dict[str, Any]:
    matches = find_duplicates(
        new=req.submission,
        existing=req.existing,
        identifier_fields=req.identifier_fields,
        fuzzy_fields=req.fuzzy_fields,
        threshold=req.threshold,
    )
    return {"matches": [m.model_dump(mode="json") for m in matches]}


@app.post("/ai/route-submission")
def route(
    req: RouteSubmissionRequest,
    _auth: None = Depends(require_api_key),
) -> dict[str, Any]:
    try:
        return route_submission(**req.model_dump())
    except Exception as ex:
        _raise_http_for_ai_error(ex)


@app.post("/ai/generate-workflow")
def gen_workflow(
    req: GenerateWorkflowRequest,
    _auth: None = Depends(require_api_key),
) -> dict[str, Any]:
    try:
        return generate_workflow(req.prompt, req.form_schema, req.reviewers, req.name)
    except Exception as ex:
        _raise_http_for_ai_error(ex)


@app.post("/ai/generate-report")
def gen_report(
    req: GenerateReportRequest,
    _auth: None = Depends(require_api_key),
) -> dict[str, Any]:
    try:
        return to_json(generate_report(req.submissions, req.form_title, req.period))
    except Exception as ex:
        _raise_http_for_ai_error(ex)


@app.post("/ai/detect-duplicates")
def detect_duplicates(req: DuplicateCheckRequest, x_api_key: Optional[str] = Header(None)):
    _auth: None = Depends(require_api_key),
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
    _auth: None = Depends(require_api_key),
    return route_submission(**req.model_dump())


@app.post("/ai/generate-workflow")
def gen_workflow(req: GenerateWorkflowRequest, x_api_key: Optional[str] = Header(None)) -> dict[str, Any]:
    _auth: None = Depends(require_api_key),
    try:
        return generate_workflow(req.prompt, req.form_schema, req.reviewers, req.name)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.post("/ai/generate-report")
def gen_report(req: GenerateReportRequest, x_api_key: Optional[str] = Header(None)) -> dict[str, Any]:
    _auth: None = Depends(require_api_key),
    try:
        return to_json(generate_report(req.submissions, req.form_title, req.period))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
