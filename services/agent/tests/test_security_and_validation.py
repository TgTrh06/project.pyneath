from __future__ import annotations

import base64

from fastapi.testclient import TestClient

from app.main import app
from app.reconciliation.expense_matcher import _validate_vn_mst
from app.reconciliation.models import XmlParsedFields


def test_internal_secret_fails_closed_when_unset(monkeypatch):
    monkeypatch.delenv("AGENT_INTERNAL_SECRET", raising=False)
    client = TestClient(app)

    resp = client.get("/internal/v1/demo/samples")
    assert resp.status_code == 503

    wrong = client.get(
        "/internal/v1/demo/samples",
        headers={"X-Agent-Internal-Secret": "anything"},
    )
    assert wrong.status_code == 503


def test_fastapi_health_demo_samples_and_auth(monkeypatch):
    monkeypatch.setenv("AGENT_INTERNAL_SECRET", "test-secret-token")
    client = TestClient(app)

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    assert client.get("/internal/v1/demo/samples").status_code == 401
    assert client.get("/internal/v1/demo/samples", headers={"X-Agent-Internal-Secret": "wrong"}).status_code == 401

    headers = {"X-Agent-Internal-Secret": "test-secret-token"}
    samples_resp = client.get("/internal/v1/demo/samples", headers=headers)
    assert samples_resp.status_code == 200
    samples = samples_resp.json()
    assert len(samples) == 4

    dl = client.get("/internal/v1/demo/samples/SAMPLE_CLEAN_XML/download", headers=headers)
    assert dl.status_code == 200
    assert b"<HDon>" in dl.content

    ext_resp = client.post(
        "/internal/v1/reconciliation/extract",
        headers=headers,
        json={
            "filename": "INV-2026-0101-clean.xml",
            "mimeType": "application/xml",
            "docType": "invoice_xml",
            "contentBase64": base64.b64encode(dl.content).decode("ascii"),
        },
    )
    assert ext_resp.status_code == 200
    assert ext_resp.json()["xmlParsedFields"]["invoiceNumber"] == "00000101"


def test_extract_corrupt_pdf_and_image_return_422_not_500(monkeypatch):
    monkeypatch.setenv("AGENT_INTERNAL_SECRET", "test-secret-token")
    client = TestClient(app)
    headers = {"X-Agent-Internal-Secret": "test-secret-token"}

    for filename, mime, doc_type in [
        ("corrupt.pdf", "application/pdf", "invoice_pdf"),
        ("corrupt.png", "image/png", "invoice_image"),
    ]:
        resp = client.post(
            "/internal/v1/reconciliation/extract",
            headers=headers,
            json={
                "filename": filename,
                "mimeType": mime,
                "docType": doc_type,
                "contentBase64": base64.b64encode(b"not-a-valid-binary").decode("ascii"),
            },
        )
        assert resp.status_code in (400, 422), f"Expected 400/422 for {filename}, got {resp.status_code}"


def test_xml_parsed_fields_accepts_null_values():
    parsed = XmlParsedFields.model_validate(
        {
            "invoiceNumber": None,
            "invoiceSeries": None,
            "issueDate": None,
            "sellerName": None,
            "sellerTaxCode": None,
            "buyerName": None,
            "buyerTaxCode": None,
            "sellerBankAccount": None,
            "subtotalVnd": None,
            "vatAmountVnd": None,
            "totalVnd": None,
        }
    )
    assert parsed.invoiceNumber == ""
    assert parsed.subtotalVnd == 0
    assert parsed.totalVnd == 0


def test_expense_matcher_mst_validates_branch_suffix():
    assert _validate_vn_mst("0312456782") is True
    assert _validate_vn_mst("0312456782-001") is True
    assert _validate_vn_mst("0312456782-000") is False
    assert _validate_vn_mst("0312456782-INVALID") is False
    assert _validate_vn_mst("0312456783") is False
