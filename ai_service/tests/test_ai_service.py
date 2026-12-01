
import groq
import httpx
import pytest
from langchain_core.runnables import RunnableLambda
from pydantic import ValidationError

# Ensure ai_service directory is importable
AI_SERVICE_DIR = Path(__file__).resolve().parents[1]
if str(AI_SERVICE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_SERVICE_DIR))

import api  # noqa: E402
import client  # noqa: E402
import form_generator  # noqa: E402
import workflow_router  # noqa: E402


@pytest.fixture
def valid_env(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "test-groq-key-not-real")
    monkeypatch.setenv("AI_SERVICE_KEY", "test-service-secret-key")
    monkeypatch.setenv("GROQ_MODEL", "openai/gpt-oss-120b")
    monkeypatch.setenv("GROQ_TIMEOUT_SECONDS", "15")
    monkeypatch.setenv("GROQ_MAX_RETRIES", "2")


def _request(method: str, path: str, **kwargs) -> httpx.Response:
    async def _run():
        async with api.lifespan(api.app):
            transport = httpx.ASGITransport(app=api.app)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://test"
            ) as ac:
                return await ac.request(method, path, **kwargs)

    return asyncio.run(_run())


def _fake_httpx_request():
    return httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")


def _fake_httpx_response(status_code: int):
    return httpx.Response(status_code=status_code, request=_fake_httpx_request())


# 1. FastAPI startup succeeds with valid configuration
def test_fastapi_startup_succeeds(valid_env):
    res = _request("GET", "/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


# 2. Missing or insecure API key configuration fails startup
def test_missing_api_key_configuration_fails(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    monkeypatch.setenv("AI_SERVICE_KEY", "test-service-secret-key")
    with pytest.raises(RuntimeError, match="GROQ_API_KEY"):
        client.load_and_validate_config()

    monkeypatch.setenv("GROQ_API_KEY", "test-groq-key")
    monkeypatch.delenv("AI_SERVICE_KEY", raising=False)
    with pytest.raises(RuntimeError, match="AI_SERVICE_KEY"):
        client.load_and_validate_config()

    monkeypatch.setenv("AI_SERVICE_KEY", "change-me")
    with pytest.raises(RuntimeError, match="AI_SERVICE_KEY"):
        client.load_and_validate_config()

    # FastAPI lifespan startup must also fail
    with pytest.raises(RuntimeError):
        _request("GET", "/health")


# 3. Valid form generation using mocked LLM responses (and 11. Valid API key)
def test_valid_form_generation_and_valid_api_key(valid_env):
    mocked_def = form_generator.FormDefinition(
        title="Internship Application",
        description="Application for internship",
        fields=[
            form_generator.FormField(
                id="Full Name", type="text", label="Full Name", required=True
            ),
            form_generator.FormField(
                id="cgpa", type="number", label="CGPA", required=True
            ),
            form_generator.FormField(
                id="track",
                type="select",
                label="Track",
                required=True,
                options=[
                    form_generator.FieldOption(label="Backend", value="backend"),
                    form_generator.FieldOption(label="Frontend", value="frontend"),
                ],
            ),
        ],
    )

    mock_llm = MagicMock()
    mock_llm.with_structured_output.return_value = RunnableLambda(
        lambda _pv: mocked_def
    )

    with patch.object(form_generator, "_llm", return_value=mock_llm):
        res = _request(
            "POST",
            "/ai/generate-form",
            headers={"x-api-key": "test-service-secret-key"},
            json={"prompt": "Create an internship application form"},
        )

    assert res.status_code == 200
    body = res.json()
    assert body["title"] == "Internship Application"
    assert "sections" not in body
    assert len(body["fields"]) == 3
    assert body["fields"][0]["id"] == "full_name"
    assert body["fields"][1]["type"] == "number"
    assert body["fields"][2]["options"] == [
        {"label": "Backend", "value": "backend"},
        {"label": "Frontend", "value": "frontend"},
    ]


# 4. Invalid / empty LLM output returns 502
def test_invalid_and_empty_llm_output(valid_env):
    mock_llm = MagicMock()
    mock_llm.with_structured_output.return_value = RunnableLambda(lambda _pv: None)

    with patch.object(form_generator, "_llm", return_value=mock_llm):
        res_empty = _request(
            "POST",
            "/ai/generate-form",
            headers={"x-api-key": "test-service-secret-key"},
            json={"prompt": "Create a feedback form"},
        )
    assert res_empty.status_code == 502

    mock_llm.with_structured_output.return_value = RunnableLambda(
        lambda _pv: {"invalid": "payload"}
    )
    with patch.object(form_generator, "_llm", return_value=mock_llm):
        res_malformed = _request(
            "POST",
            "/ai/generate-form",
            headers={"x-api-key": "test-service-secret-key"},
            json={"prompt": "Create a feedback form"},
        )
    assert res_malformed.status_code == 502


# 5. Unsupported field types ('file', 'radio') are rejected
def test_unsupported_field_type_rejection(valid_env):
    with pytest.raises(ValidationError):
        form_generator.FormField(
            id="resume", type="file", label="Resume", required=True
        )

    with pytest.raises(ValidationError):
        form_generator.FormField(
            id="choice", type="radio", label="Choice", required=True
        )

    # Select without options is also rejected
    with pytest.raises(ValidationError):
        form_generator.FormField(
            id="dept", type="select", label="Department", required=True, options=[]
        )


# 6. Empty prompt rejection
def test_empty_prompt_rejection(valid_env):
    res_empty = _request(
        "POST",
        "/ai/generate-form",
        headers={"x-api-key": "test-service-secret-key"},
        json={"prompt": ""},
    )
    res_whitespace = _request(
        "POST",
        "/ai/generate-form",
        headers={"x-api-key": "test-service-secret-key"},
        json={"prompt": "    "},
    )
    assert res_empty.status_code in (400, 422)
    assert res_whitespace.status_code == 400


# 7. Oversized prompt rejection (LLM is never called)
def test_oversized_prompt_rejection(valid_env):
    oversized = "a" * (form_generator.MAX_PROMPT_LENGTH + 1)
    with patch.object(form_generator, "_llm") as mock_llm_factory:
        res = _request(
            "POST",
            "/ai/generate-form",
            headers={"x-api-key": "test-service-secret-key"},
            json={"prompt": oversized},
        )
    assert res.status_code in (400, 422)
    mock_llm_factory.assert_not_called()


# 8. Groq timeout returns 504
def test_groq_timeout_returns_504(valid_env):
    def _raise_timeout(_pv):
        raise groq.APITimeoutError(request=_fake_httpx_request())

    mock_llm = MagicMock()
    mock_llm.with_structured_output.return_value = RunnableLambda(_raise_timeout)

    with patch.object(form_generator, "_llm", return_value=mock_llm):
        res = _request(
            "POST",
            "/ai/generate-form",
            headers={"x-api-key": "test-service-secret-key"},
            json={"prompt": "Create an event registration form"},
        )
    assert res.status_code == 504


# 9. Groq rate limit returns 429
def test_groq_rate_limit_returns_429(valid_env):
    def _raise_rate_limit(_pv):
        raise groq.RateLimitError(
            message="Rate limit exceeded",
            response=_fake_httpx_response(429),
            body={"error": {"message": "Rate limit exceeded"}},
        )

    mock_llm = MagicMock()
    mock_llm.with_structured_output.return_value = RunnableLambda(_raise_rate_limit)

    with patch.object(form_generator, "_llm", return_value=mock_llm):
        res = _request(
            "POST",
            "/ai/generate-form",
            headers={"x-api-key": "test-service-secret-key"},
            json={"prompt": "Create a survey form"},
        )
    assert res.status_code == 429


# 10. Authentication failure returns 401
def test_authentication_failure_returns_401(valid_env):
    res_missing = _request("POST", "/ai/generate-form", json={"prompt": "Test form"})
    res_wrong = _request(
        "POST",
        "/ai/generate-form",
        headers={"x-api-key": "wrong-key"},
        json={"prompt": "Test form"},
    )
    assert res_missing.status_code == 401
    assert res_wrong.status_code == 401


# 12. No automatic database persistence + ChatGroq bounded timeout/retries configured
def test_no_db_persistence_and_bounded_llm_config(valid_env):
    with patch("client.ChatGroq") as mock_chat_groq:
        client._llm()
        mock_chat_groq.assert_called_once_with(
            model="openai/gpt-oss-120b",
            temperature=0,
            groq_api_key="test-groq-key-not-real",
            request_timeout=15.0,
            max_retries=2,
        )

    api_source = (AI_SERVICE_DIR / "api.py").read_text(encoding="utf-8").lower()
    fg_source = (
        (AI_SERVICE_DIR / "form_generator.py").read_text(encoding="utf-8").lower()
    )
    for forbidden in ("sqlalchemy", "pymysql", "mysql.connector", "sqlite3"):
        assert forbidden not in api_source
        assert forbidden not in fg_source


def test_workflow_generation_and_timeout_handling(valid_env):
    sample_schema = {
        "fields": [
            {"id": "amount", "type": "number", "label": "Amount", "required": True},
        ]
    }
    sample_reviewers = [
        {"id": "11111111-1111-1111-1111-111111111111", "name": "Rev One"}
    ]
    mocked_plan = workflow_router.WorkflowPlan(
        name="High Value Approval",
        steps=[
            workflow_router.Step(
                reviewer_id="11111111-1111-1111-1111-111111111111",
                field_id="amount",
                operator="GREATER_THAN",
                value="5000",
            )
        ],
    )
    mock_llm = MagicMock()
    mock_llm.with_structured_output.return_value = RunnableLambda(lambda _pv: mocked_plan)

    with patch.object(workflow_router, "_llm", return_value=mock_llm):
        res = _request(
            "POST",
            "/ai/generate-workflow",
            headers={"x-api-key": "test-service-secret-key"},
            json={
                "prompt": "Route high amounts above 5000 to Rev One",
                "formSchema": sample_schema,
                "reviewers": sample_reviewers,
            },
        )
    assert res.status_code == 200
    body = res.json()
    assert body["name"] == "High Value Approval"
    assert any(n["type"] == "CONDITION" for n in body["graph"]["nodes"])

    def _raise_timeout(_pv):
        raise groq.APITimeoutError(request=_fake_httpx_request())

    mock_llm.with_structured_output.return_value = RunnableLambda(_raise_timeout)
    with patch.object(workflow_router, "_llm", return_value=mock_llm):
        res_timeout = _request(
            "POST",
            "/ai/generate-workflow",
            headers={"x-api-key": "test-service-secret-key"},
            json={
                "prompt": "Route high amounts above 5000 to Rev One",
                "formSchema": sample_schema,
                "reviewers": sample_reviewers,
            },
        )
    assert res_timeout.status_code == 504
