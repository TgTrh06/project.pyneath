from __future__ import annotations

import base64
import io
import zipfile

from app.reconciliation.document_extractor import extract_document
from app.reconciliation.graph import run_reconcile_pipeline
from app.reconciliation.models import (
    ExtractDocumentRequest,
    GrnInput,
    GrnLineInput,
    PurchaseOrderInput,
    PurchaseOrderLineInput,
    ReconcileBundleRequest,
    ReconcileDocumentInput,
    VerifiedBankAccountInput,
    WatchlistItemInput,
)
from app.reconciliation.sample_generator import get_scenarios


def test_all_six_scenarios_generated_with_valid_binaries():
    scenarios = get_scenarios()
    expected_ids = {
        "S1_CLEAN_MATCH",
        "S2_PRICE_QTY_MISMATCH",
        "S3_XML_PDF_TAMPER",
        "S4_SCANNED_LOW_CONFIDENCE",
        "S5_BEC_RISKY_MST",
        "S6_SEMANTIC_BUNDLED_ZIP",
    }
    assert set(scenarios.keys()) == expected_ids

    for sc_id, sc in scenarios.items():
        assert len(sc.files) >= 2, f"{sc_id} missing files"
        for fname, f in sc.files.items():
            assert len(f.content) > 100
            if fname.endswith(".xml"):
                assert b"<HDon>" in f.content
            elif fname.endswith(".pdf"):
                assert f.content.startswith(b"%PDF-")
            elif fname.endswith(".png"):
                assert f.content.startswith(b"\x89PNG")
            elif fname.endswith(".zip"):
                assert f.content.startswith(b"PK")
                with zipfile.ZipFile(io.BytesIO(f.content), "r") as zf:
                    names = zf.namelist()
                    assert len(names) == 4


def test_scenarios_end_to_end_extraction_and_evaluation():
    scenarios = get_scenarios()

    def to_doc_input(sample_file) -> ReconcileDocumentInput:
        ext = extract_document(
            ExtractDocumentRequest(
                filename=sample_file.filename,
                mimeType=sample_file.mimeType,
                docType=sample_file.docType,
                contentBase64=base64.b64encode(sample_file.content).decode("ascii"),
            )
        )
        return ReconcileDocumentInput(
            documentId=sample_file.filename,
            filename=sample_file.filename,
            docType=sample_file.docType,
            xmlParsedFields=ext.xmlParsedFields,
            ocrFields=ext.ocrFields,
            lineItems=ext.lineItems,
            boundingBoxes=ext.boundingBoxes,
        )

    # S1: Clean match
    s1 = scenarios["S1_CLEAN_MATCH"]
    s1_docs = [to_doc_input(s1.files["INV-2026-0001.xml"]), to_doc_input(s1.files["INV-2026-0001.pdf"])]
    s1_po = PurchaseOrderInput(
        poNumber="PO-2026-001",
        vendorTaxCode="0100109106",
        subtotalVnd=20500000,
        vatVnd=2050000,
        totalVnd=22550000,
        lineItems=[
            PurchaseOrderLineInput(id="p1", lineNo=1, sku="SKU-PPR-A4", description="Giấy in A4 Double A 80gsm", unit="thùng", quantity=20, unitPriceVnd=450000, lineTotalVnd=9000000),
            PurchaseOrderLineInput(id="p2", lineNo=2, sku="SKU-TON-85A", description="Hộp mực máy in HP 85A chính hãng", unit="hộp", quantity=10, unitPriceVnd=1150000, lineTotalVnd=11500000),
        ],
    )
    s1_grn = GrnInput(
        grnNumber="GRN-2026-001",
        lineItems=[
            GrnLineInput(id="g1", poLineItemId="p1", lineNo=1, description="Giấy A4", receivedQty=20),
            GrnLineInput(id="g2", poLineItemId="p2", lineNo=2, description="Mực HP", receivedQty=10),
        ],
    )
    res_s1 = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="s1",
            organizationId="org",
            documents=s1_docs,
            purchaseOrder=s1_po,
            grn=s1_grn,
            verifiedBankAccounts=[VerifiedBankAccountInput(accountNumber="19034567890011")],
            allowLiveLlm=False,
        )
    )
    assert res_s1.recommendedStatus == "proposed_approval"
    assert res_s1.overallStatus == "matched"
    assert res_s1.fraudFindings == []

    # S2: Price & qty mismatch
    s2 = scenarios["S2_PRICE_QTY_MISMATCH"]
    s2_docs = [to_doc_input(s2.files["INV-2026-0002.xml"])]
    s2_po = PurchaseOrderInput(
        poNumber="PO-2026-002",
        vendorTaxCode="0100684378",
        subtotalVnd=25000000,
        vatVnd=2500000,
        totalVnd=27500000,
        lineItems=[
            PurchaseOrderLineInput(id="p2-1", lineNo=1, sku="SKU-CAT6", description="Cáp mạng Cat6 UTP cuộn 305m", unit="cuộn", quantity=10, unitPriceVnd=2500000, lineTotalVnd=25000000),
        ],
    )
    s2_grn = GrnInput(
        grnNumber="GRN-2026-002",
        lineItems=[GrnLineInput(id="g2-1", poLineItemId="p2-1", lineNo=1, description="Cáp mạng Cat6", receivedQty=10)],
    )
    res_s2 = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="s2",
            organizationId="org",
            documents=s2_docs,
            purchaseOrder=s2_po,
            grn=s2_grn,
            allowLiveLlm=False,
        )
    )
    assert res_s2.recommendedStatus == "discrepancy"
    assert res_s2.overallStatus == "mismatch"
    assert any(d.code == "QTY_EXCEEDS_GRN" for d in res_s2.discrepancies)
    assert any(d.code == "UNIT_PRICE_MISMATCH" and not d.withinTolerance for d in res_s2.discrepancies)

    # S3: XML vs PDF Tamper
    s3 = scenarios["S3_XML_PDF_TAMPER"]
    s3_docs = [to_doc_input(s3.files["INV-2026-0003.xml"]), to_doc_input(s3.files["INV-2026-0003-tampered.pdf"])]
    res_s3 = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="s3",
            organizationId="org",
            documents=s3_docs,
            verifiedBankAccounts=[VerifiedBankAccountInput(accountNumber="19034567890011")],
            allowLiveLlm=False,
        )
    )
    assert res_s3.recommendedStatus == "fraud_flagged"
    assert res_s3.overallStatus == "fraud_blocked"
    assert res_s3.riskLevel == "critical"
    assert any(f.code == "XML_PDF_TAMPER" for f in res_s3.fraudFindings)

    # S5: BEC & Risky MST
    s5 = scenarios["S5_BEC_RISKY_MST"]
    s5_docs = [to_doc_input(s5.files["INV-2026-0005-bec.xml"])]
    res_s5 = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="s5",
            organizationId="org",
            documents=s5_docs,
            verifiedBankAccounts=[VerifiedBankAccountInput(accountNumber="19034567890011")],
            mstWatchlist=[WatchlistItemInput(taxCode="0399999991", companyName="Công ty Ma Trận Ảo", riskLevel="critical", reason="Cảnh báo rủi ro hóa đơn")],
            allowLiveLlm=False,
        )
    )
    s5_codes = {f.code for f in res_s5.fraudFindings}
    assert res_s5.recommendedStatus == "fraud_flagged"
    assert {"MST_CHECKSUM_INVALID", "MST_WATCHLIST_HIT", "BANK_ACCOUNT_CHANGED", "MISSING_DIGITAL_SIGNATURE"}.issubset(s5_codes)

    # S4: Scanned low confidence (graceful fallback on Windows or real Tesseract on Linux)
    s4 = scenarios["S4_SCANNED_LOW_CONFIDENCE"]
    s4_png_doc = to_doc_input(s4.files["INV-2026-0004-scan.png"])
    assert any(b.needsReview and b.confidence < 0.85 for b in s4_png_doc.boundingBoxes)
    res_s4 = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="s4",
            organizationId="org",
            documents=[s4_png_doc],
            allowLiveLlm=False,
        )
    )
    assert res_s4.recommendedStatus == "needs_review"

    # S6: Semantic bundled ZIP
    s6 = scenarios["S6_SEMANTIC_BUNDLED_ZIP"]
    s6_zip = s6.files["bundle-S6-semantic.zip"].content
    with zipfile.ZipFile(io.BytesIO(s6_zip), "r") as zf:
        inv_xml_bytes = zf.read("INV-2026-0006.xml")
    s6_ext = extract_document(
        ExtractDocumentRequest(
            filename="INV-2026-0006.xml",
            mimeType="application/xml",
            docType="invoice_xml",
            contentBase64=base64.b64encode(inv_xml_bytes).decode("ascii"),
        )
    )
    s6_po = PurchaseOrderInput(
        poNumber="PO-2026-006",
        vendorTaxCode="0312345673",
        subtotalVnd=14150000,
        vatVnd=1415000,
        totalVnd=15565000,
        lineItems=[
            PurchaseOrderLineInput(id="p6-1", lineNo=1, description="Giấy in photocopy A4 Double A 80gsm", unit="thùng", quantity=15, unitPriceVnd=450000, lineTotalVnd=6750000),
            PurchaseOrderLineInput(id="p6-2", lineNo=2, description="Hộp mực máy in laser HP", unit="hộp", quantity=6, unitPriceVnd=1150000, lineTotalVnd=6900000),
            PurchaseOrderLineInput(id="p6-3", lineNo=3, description="Dịch vụ vận chuyển giao hàng văn phòng", unit="lần", quantity=1, unitPriceVnd=500000, lineTotalVnd=500000),
        ],
    )
    s6_grn = GrnInput(
        grnNumber="GRN-2026-006",
        lineItems=[
            GrnLineInput(id="g6-1", poLineItemId="p6-1", lineNo=1, description="Giấy A4", receivedQty=15),
            GrnLineInput(id="g6-2", poLineItemId="p6-2", lineNo=2, description="Mực HP", receivedQty=6),
            GrnLineInput(id="g6-3", poLineItemId="p6-3", lineNo=3, description="Vận chuyển", receivedQty=1),
        ],
    )
    res_s6 = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="s6",
            organizationId="org",
            documents=[
                ReconcileDocumentInput(
                    documentId="s6-xml",
                    filename="INV-2026-0006.xml",
                    docType="invoice_xml",
                    xmlParsedFields=s6_ext.xmlParsedFields,
                    lineItems=s6_ext.lineItems,
                )
            ],
            purchaseOrder=s6_po,
            grn=s6_grn,
            verifiedBankAccounts=[VerifiedBankAccountInput(accountNumber="0451000223344")],
            allowLiveLlm=False,
        )
    )
    assert res_s6.recommendedStatus == "proposed_approval"
    assert len(res_s6.semanticMatches) == 3
    assert all(m.status == "matched" for m in res_s6.semanticMatches)
