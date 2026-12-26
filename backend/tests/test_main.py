"""Automated test suite for Smart Crop Advisor FastAPI backend."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
from fastapi.testclient import TestClient
from openai import RateLimitError

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from main import Settings, create_app  # noqa: E402


def _make_settings(**overrides) -> Settings:
    base = dict(
        groq_api_key="test-key-never-exposed",
        groq_base_url="https://api.groq.com/openai/v1",
        groq_model="openai/gpt-oss-120b",
        groq_fallback_model="openai/gpt-oss-20b",
        groq_timeout_seconds=5.0,
        allowed_origins=["https://smart-crop.web.app", "http://localhost:5000"],
        cache_ttl_seconds=3600,
        cache_max_size=64,
        rate_limit_rpm=5,
        rate_limit_rpd=10,
    )
    base.update(overrides)
    return Settings(**base)


def _mock_completion(payload: dict) -> SimpleNamespace:
    return SimpleNamespace(
        choices=[
            SimpleNamespace(
                message=SimpleNamespace(content=json.dumps(payload, ensure_ascii=False))
            )
        ]
    )


def _build_client(mock_create: AsyncMock, **settings_overrides) -> TestClient:
    app = create_app(_make_settings(**settings_overrides))
    app.state.groq_client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=mock_create))
    )
    return TestClient(app)


def test_health_endpoint_returns_ok() -> None:
    mock_create = AsyncMock()
    client = _build_client(mock_create)

    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}
    mock_create.assert_not_called()


def test_validation_rejects_short_symptoms_without_calling_groq() -> None:
    mock_create = AsyncMock()
    client = _build_client(mock_create)

    res = client.post(
        "/advise",
        json={"zao": "Mahindi", "eneo": "Arusha", "dalili": "Njano"},
    )
    assert res.status_code == 422
    assert "herufi 10" in res.json()["detail"]
    mock_create.assert_not_called()


def test_validation_rejects_whitespace_only_fields_without_calling_groq() -> None:
    mock_create = AsyncMock()
    client = _build_client(mock_create)

    res = client.post(
        "/advise",
        json={"zao": "   ", "eneo": "Arusha", "dalili": "            "},
    )
    assert res.status_code == 422
    mock_create.assert_not_called()


def test_advise_returns_structured_swahili_json_and_caches_repeat_query() -> None:
    expected = {
        "utambuzi_wa_awali": "Inawezekana ni upungufu wa naitrojeni au madoa ya majani.",
        "hatua_za_kuchukua": [
            "Kagua unyevu wa udongo na uondoe magugu kuzunguka shina.",
            "Ondoa majani yaliyoathirika sana ili kupunguza kuenea.",
        ],
        "tahadhari": "Thibitisha na afisa ugani wa kata yako kabla ya kupulizia dawa.",
    }
    mock_create = AsyncMock(return_value=_mock_completion(expected))
    client = _build_client(mock_create)

    payload = {
        "zao": "Mahindi",
        "eneo": "Arusha",
        "dalili": "Majani ya chini yanageuka njano na yana madoa ya kahawia.",
    }

    first = client.post("/advise", json=payload)
    assert first.status_code == 200
    assert first.headers["X-Cache"] == "MISS"
    assert first.json() == expected
    assert mock_create.await_count == 1

    # Normalized whitespace/casing query should hit cache without calling Groq again.
    second = client.post(
        "/advise",
        json={
            "zao": "  mahindi ",
            "eneo": "arusha",
            "dalili": "majani ya chini   yanageuka njano na yana madoa ya kahawia.",
        },
    )
    assert second.status_code == 200
    assert second.headers["X-Cache"] == "HIT"
    assert second.json() == expected
    assert mock_create.await_count == 1


def test_advise_falls_back_when_primary_model_hits_rate_limit() -> None:
    expected = {
        "utambuzi_wa_awali": "Huenda ni ukungu wa mapema kwenye nyanya.",
        "hatua_za_kuchukua": ["Punguza umwagiliaji wa juu ya majani jioni."],
        "tahadhari": "Wasiliana na afisa ugani wa kata yako.",
    }
    req = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    resp = httpx.Response(429, request=req)
    rate_limit_exc = RateLimitError("Rate limit exceeded", response=resp, body=None)

    mock_create = AsyncMock(side_effect=[rate_limit_exc, _mock_completion(expected)])
    client = _build_client(mock_create)

    res = client.post(
        "/advise",
        json={
            "zao": "Nyanya",
            "eneo": "Morogoro",
            "dalili": "Majani yana madoa meusi yenye duara na yanakauka.",
        },
    )
    assert res.status_code == 200
    assert res.json() == expected
    assert mock_create.await_count == 2
    assert mock_create.await_args_list[0].kwargs["model"] == "openai/gpt-oss-120b"
    assert mock_create.await_args_list[1].kwargs["model"] == "openai/gpt-oss-20b"


def test_per_ip_rate_limit_protects_groq_quota() -> None:
    mock_create = AsyncMock(
        return_value=_mock_completion(
            {
                "utambuzi_wa_awali": "Ushauri wa awali.",
                "hatua_za_kuchukua": ["Kagua shamba asubuhi."],
                "tahadhari": "Wasiliana na afisa ugani.",
            }
        )
    )
    client = _build_client(mock_create, rate_limit_rpm=2, rate_limit_rpd=5)

    for idx in range(2):
        res = client.post(
            "/advise",
            json={
                "zao": "Mahindi",
                "eneo": "Mbeya",
                "dalili": f"Dalili za majani kukauka sehemu namba {idx} shambani.",
            },
        )
        assert res.status_code == 200

    blocked = client.post(
        "/advise",
        json={
            "zao": "Mahindi",
            "eneo": "Mbeya",
            "dalili": "Dalili za tatu ndani ya dakika moja zisizoruhusiwa.",
        },
    )
    assert blocked.status_code == 429
    assert "subiri" in blocked.json()["detail"].lower()


def test_cors_blocks_unlisted_origin_and_allows_firebase_origin() -> None:
    mock_create = AsyncMock()
    client = _build_client(mock_create)

    allowed = client.options(
        "/advise",
        headers={
            "Origin": "https://smart-crop.web.app",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert allowed.headers.get("access-control-allow-origin") == "https://smart-crop.web.app"

    disallowed = client.options(
        "/advise",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert "access-control-allow-origin" not in disallowed.headers
