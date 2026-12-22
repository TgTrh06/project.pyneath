from __future__ import annotations

import base64
import json

from fastapi.testclient import TestClient

from app.main import app
from app.reconciliation.graph import run_reconcile_pipeline, stream_reconcile_pipeline
from app.reconciliation.models import (
    GrnInput,
    GrnLineInput,
    LineItem,
    PurchaseOrderInput,
    PurchaseOrderLineInput,
    ReconcileBundleRequest,
    ReconcileDocumentInput,
)
from app.reconciliation.sample_generator import get_scenarios


def test_langgraph_bilingual_semantic_match_and_stream():
    req = ReconcileBundleRequest(
        bundleId="bundle-sem",
        organizationId="org-1",
        allowLiveLlm=False,
        documents=[
            ReconcileDocumentInput(
                documentId="d-sem",
                filename="inv-en.pdf",
                docType="invoice_pdf",
                ocrFields={
                    "invoiceNumber": "INV-2026-0006",
                    "invoiceSeries": "1C26TBB",
                    "sellerTaxCode": "0312345673",
                    "sellerBankAccount": "0451000223344",
                    "subtotalVnd": 14150000,
                    "vatRate": 10.0,
                    "vatAmountVnd": 1415000,
                    "totalVnd": 15565000,
                },
                lineItems=[
                    LineItem(
                        lineNo=1,
                        description="A4 Photocopy Paper Double A 80gsm",
                        unit="box",
                        quantity=15,
                        unitPriceVnd=450000,
                        vatAmountVnd=675000,
                        lineTotalVnd=6750000,
                    ),
                    LineItem(
                        lineNo=2,
                        description="Laser Printer Toner Cartridge HP",
                        unit="pcs",
                        quantity=6,
                        unitPriceVnd=1150000,
                        vatAmountVnd=690000,
                        lineTotalVnd=6900000,
                    ),
                    LineItem(
                        lineNo=3,
                        description="Freight & Office Delivery Service",
                        unit="lần",
                        quantity=1,
                        unitPriceVnd=500000,
                        vatAmountVnd=50000,
                        lineTotalVnd=500000,
                    ),
                ],
            )
        ],
        purchaseOrder=PurchaseOrderInput(
            id="po-1",
            poNumber="PO-2026-006",
            vendorTaxCode="0312345673",
            subtotalVnd=14150000,
            vatVnd=1415000,
            totalVnd=15565000,
            lineItems=[
                PurchaseOrderLineInput(
                    id="pol-1",
                    lineNo=1,
                    description="Giấy in photocopy A4 Double A 80gsm",
                    unit="thùng",
                    quantity=15,
                    unitPriceVnd=450000,
                    lineTotalVnd=6750000,
                ),
                PurchaseOrderLineInput(
                    id="pol-2",
                    lineNo=2,
                    description="Hộp mực máy in laser HP",
                    unit="hộp",
                    quantity=6,
                    unitPriceVnd=1150000,
                    lineTotalVnd=6900000,
                ),
                PurchaseOrderLineInput(
                    id="pol-3",
                    lineNo=3,
                    description="Dịch vụ vận chuyển giao hàng văn phòng",
                    unit="lần",
                    quantity=1,
                    unitPriceVnd=500000,
                    lineTotalVnd=500000,
                ),
            ],
        ),
        grn=GrnInput(
            id="grn-1",
            grnNumber="GRN-2026-006",
            lineItems=[
                GrnLineInput(id="grnl-1", poLineItemId="pol-1", lineNo=1, description="Giấy A4", receivedQty=15),
                GrnLineInput(id="grnl-2", poLineItemId="pol-2", lineNo=2, description="Mực HP", receivedQty=6),
                GrnLineInput(id="grnl-3", poLineItemId="pol-3", lineNo=3, description="Vận chuyển", receivedQty=1),
            ],
        ),
    )

    res = run_reconcile_pipeline(req)
    assert res.recommendedStatus == "proposed_approval"
    assert res.overallStatus == "matched"
    assert len(res.semanticMatches) == 3
    assert all(m.status == "matched" and m.similarityScore >= 0.62 for m in res.semanticMatches)
    assert len(res.pipelineTrace) == 4

    events = list(stream_reconcile_pipeline(req))
    event_names = [e[0] for e in events]
    assert event_names.count("stage") == 8
    assert "match_completed" in event_names
    assert event_names[-1] == "done"


def test_fastapi_endpoints_and_internal_secret(monkeypatch):
    monkeypatch.setenv("AGENT_INTERNAL_SECRET", "super-secret-token")
    client = TestClient(app)

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"
    assert health.json()["service"] == "pyneath-reconciliation-agent"

    # Missing or wrong secret -> 401
    unauth = client.get("/internal/v1/showcase/scenarios")
    assert unauth.status_code == 401

    wrong = client.get("/internal/v1/showcase/scenarios", headers={"X-Agent-Internal-Secret": "wrong"})
    assert wrong.status_code == 401

    headers = {"X-Agent-Internal-Secret": "super-secret-token"}
    scenarios_resp = client.get("/internal/v1/showcase/scenarios", headers=headers)
    assert scenarios_resp.status_code == 200
    scenarios = scenarios_resp.json()
    assert len(scenarios) == 6

    dl = client.get(
        "/internal/v1/showcase/scenarios/S1_CLEAN_MATCH/download/INV-2026-0001.xml",
        headers=headers,
    )
    assert dl.status_code == 200
    assert b"<HDon>" in dl.content

    bad_dl = client.get(
        "/internal/v1/showcase/scenarios/S1_CLEAN_MATCH/download/does-not-exist.xml",
        headers=headers,
    )
    assert bad_dl.status_code == 404

    # Extract endpoint
    s1 = get_scenarios()["S1_CLEAN_MATCH"].files["INV-2026-0001.xml"]
    ext_resp = client.post(
        "/internal/v1/reconciliation/extract",
        headers=headers,
        json={
            "filename": s1.filename,
            "mimeType": s1.mimeType,
            "docType": s1.docType,
            "contentBase64": base64.b64encode(s1.content).decode("ascii"),
        },
    )
    assert ext_resp.status_code == 200
    ext_json = ext_resp.json()
    assert ext_json["xmlParsedFields"]["invoiceNumber"] == "INV-2026-0001"

    # Evaluate + SSE Stream endpoints
    eval_payload = {
        "bundleId": "b-api-1",
        "organizationId": "org-api-1",
        "allowLiveLlm": False,
        "documents": [
            {
                "documentId": "doc-1",
                "filename": s1.filename,
                "docType": "invoice_xml",
                "xmlParsedFields": ext_json["xmlParsedFields"],
                "lineItems": ext_json["lineItems"],
            }
        ],
    }
    ev_resp = client.post("/internal/v1/reconciliation/evaluate", headers=headers, json=eval_payload)
    assert ev_resp.status_code == 200
    assert ev_resp.json()["recommendedStatus"] == "proposed_approval"

    stream_resp = client.post("/internal/v1/reconciliation/evaluate/stream", headers=headers, json=eval_payload)
    assert stream_resp.status_code == 200
    assert "event: done" in stream_resp.text
    for line in stream_resp.text.splitlines():
        if line.startswith("data: ") and '"type": "done"' in line:
            done_obj = json.loads(line[6:])
            assert done_obj["result"]["overallStatus"] == "matched"
