import os
from dataclasses import dataclass
from pathlib import Path
from typing import TypeVar

import groq
from dotenv import load_dotenv
from langchain_core.exceptions import OutputParserException
from langchain_groq import ChatGroq
from pydantic import BaseModel, ValidationError

# Load ai_service/.env first, then repository root .env without overriding process env vars
_SERVICE_DIR = Path(__file__).resolve().parent
load_dotenv(_SERVICE_DIR / ".env")
load_dotenv(_SERVICE_DIR.parent / ".env")

DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b"
DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_MAX_RETRIES = 2
INSECURE_DEFAULT_API_KEY = "change-me"


class AIServiceError(Exception):
    """Base error for AI generation failures."""


class EmptyLLMResponseError(AIServiceError):
    """Raised when the LLM returns an empty/null response."""


class MalformedLLMOutputError(AIServiceError):
    """Raised when the LLM returns invalid or unsupported structured output."""


class AIServiceTimeoutError(AIServiceError):
    """Raised when Groq request exceeds configured timeout."""


class AIServiceRateLimitError(AIServiceError):
    """Raised when Groq rate limits are exceeded."""


class AIUpstreamBadRequestError(AIServiceError):
    """Raised when Groq rejects the request as invalid (do not retry)."""


class AIServiceUpstreamError(AIServiceError):
    """Raised on upstream Groq connectivity/auth/server failures."""


TModel = TypeVar("TModel", bound=BaseModel)


def invoke_structured_llm(chain, payload: dict, expected_type: type[TModel]) -> TModel:
    """Invoke a LangChain structured-output runnable with uniform Groq error mapping."""
    try:
        result = chain.invoke(payload)
    except groq.APITimeoutError as ex:
        raise AIServiceTimeoutError("Groq request timed out.") from ex
    except groq.RateLimitError as ex:
        raise AIServiceRateLimitError("Groq rate limit exceeded. Please retry later.") from ex
    except groq.BadRequestError as ex:
        raise AIUpstreamBadRequestError("Invalid request rejected by Groq.") from ex
    except (groq.AuthenticationError, groq.PermissionDeniedError) as ex:
        raise AIServiceUpstreamError("Groq authentication failed.") from ex
    except (groq.APIConnectionError, groq.APIStatusError, groq.GroqError) as ex:
        raise AIServiceUpstreamError("Upstream Groq service error.") from ex
    except (OutputParserException, ValidationError, TypeError, ValueError) as ex:
        raise MalformedLLMOutputError("Model returned malformed or unsupported structured output.") from ex

    if result is None:
        raise EmptyLLMResponseError("Model returned an empty response.")

    if isinstance(result, dict):
        try:
            return expected_type.model_validate(result)
        except ValidationError as ex:
            raise MalformedLLMOutputError("Model returned invalid structured schema.") from ex
    if not isinstance(result, expected_type):
        raise MalformedLLMOutputError("Unexpected model output type.")
    return result


@dataclass(frozen=True)
class AIServiceConfig:
    groq_api_key: str
    ai_service_key: str
    groq_model: str
    timeout_seconds: float
    max_retries: int


def load_and_validate_config() -> AIServiceConfig:
    groq_api_key = (os.getenv("GROQ_API_KEY") or "").strip()
    if not groq_api_key:
        raise RuntimeError("Missing required GROQ_API_KEY environment variable.")

    ai_service_key = (os.getenv("AI_SERVICE_KEY") or "change-me").strip()
    if not ai_service_key or ai_service_key == INSECURE_DEFAULT_API_KEY:
        raise RuntimeError(
            "Missing or insecure AI_SERVICE_KEY environment variable. "
            "Provide a strong secret value."
        )

    groq_model = (os.getenv("GROQ_MODEL") or DEFAULT_GROQ_MODEL).strip()
    if not groq_model:
        raise RuntimeError("GROQ_MODEL environment variable cannot be blank.")

    raw_timeout = (os.getenv("GROQ_TIMEOUT_SECONDS") or str(DEFAULT_TIMEOUT_SECONDS)).strip()
    try:
        timeout_seconds = float(raw_timeout)
    except ValueError as ex:
        raise RuntimeError("GROQ_TIMEOUT_SECONDS must be a valid number.") from ex
    if timeout_seconds < 1.0 or timeout_seconds > 120.0:
        raise RuntimeError("GROQ_TIMEOUT_SECONDS must be between 1 and 120 seconds.")

    raw_retries = (os.getenv("GROQ_MAX_RETRIES") or str(DEFAULT_MAX_RETRIES)).strip()
    try:
        max_retries = int(raw_retries)
    except ValueError as ex:
        raise RuntimeError("GROQ_MAX_RETRIES must be a valid integer.") from ex
    if max_retries < 0 or max_retries > 5:
        raise RuntimeError("GROQ_MAX_RETRIES must be between 0 and 5.")

    return AIServiceConfig(
        groq_api_key=groq_api_key,
        ai_service_key=ai_service_key,
        groq_model=groq_model,
        timeout_seconds=timeout_seconds,
        max_retries=max_retries,
    )


def _llm() -> ChatGroq:
    cfg = load_and_validate_config()
    return ChatGroq(
        model=cfg.groq_model,
        temperature=0,
        groq_api_key=cfg.groq_api_key,
        request_timeout=cfg.timeout_seconds,
        max_retries=cfg.max_retries,
    )
