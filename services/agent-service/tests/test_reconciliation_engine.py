from __future__ import annotations

from app.reconciliation.models import (
    GrnInput,
    GrnLineInput,
    LineItem,
    OcrBoundingBox,
    PurchaseOrderInput,
    PurchaseOrderLineInput,
    ReconcileBundleRequest,
    ReconcileDocumentInput,
    SemanticMatch,
    TolerancePolicyInput,
    VerifiedBankAccountInput,
    WatchlistItemInput,
    XmlParsedFields,
)
from app.reconciliation.reconciliation_engine import (
    classify_bundle_outcome,
    compute_vn_mst_check_digit,
    evaluate_fraud_shield,
    evaluate_three_way_match,
    select_primary_invoice_fields,
    validate_vn_mst,
)


def test_vn_mst_checksum_10_and_13_digits():
    d10 = compute_vn_mst_check_digit("031245678")
    valid_10 = f"031245678{d10}"
    assert validate_vn_mst(valid_10) is True
    assert validate_vn_mst(f"{valid_10}-001") is True
    assert validate_vn_mst(f"{valid_10}-000") is False

    wrong_digit = str((int(d10) + 1) % 10)
    assert validate_vn_mst(f"031245678{wrong_digit}") is False
    assert validate_vn_mst("12345") is False
    assert validate_vn_mst("") is False


def _sample_xml(
    *,
    inv_no: str = "INV-001",
    mst: str = "0100109106",
    bank: str = "19034567890011",
    total: int = 11000000,
    has_sig: bool = True,
    vat_valid: bool = True,
) -> XmlParsedFields:
    return XmlParsedFields(
        invoiceNumber=inv_no,
        invoiceSeries="1C26TAA",
        issueDate="2026-12-10",
        sellerName="NCC A",
        sellerTaxCode=mst,
        sellerBankAccount=bank,
        subtotalVnd=10000000,
        vatRate=10.0,
        vatAmountVnd=1000000,
        totalVnd=total,
        hasDigitalSignature=has_sig,
        signatureValid=has_sig,
        vatFormulaValid=vat_valid,
        lineItems=[
            LineItem(
                lineNo=1,
                description="Giấy in A4",
                unit="thùng",
                quantity=10,
                unitPriceVnd=1000000,
                vatRate=10.0,
                vatAmountVnd=1000000,
                lineTotalVnd=10000000,
            )
        ],
    )


def test_fraud_shield_detects_tamper_bec_watchlist_duplicate_and_sig():
    xml_doc = ReconcileDocumentInput(
        documentId="doc-xml",
        filename="inv.xml",
        docType="invoice_xml",
        xmlParsedFields=_sample_xml(mst="0312456789", bank="999988887777", has_sig=False, vat_valid=False),
        sha256="abc123",
    )
    tampered_pdf = ReconcileDocumentInput(
        documentId="doc-pdf",
        filename="inv.pdf",
        docType="invoice_pdf",
        ocrFields={
            "invoiceNumber": "INV-001",
            "sellerTaxCode": "0312456789",
            "sellerBankAccount": "111122223333",
            "totalVnd": 15000000,
        },
        sha256="def456",
    )
    req = ReconcileBundleRequest(
        bundleId="b-1",
        organizationId="org-1",
        documents=[xml_doc, tampered_pdf],
        verifiedBankAccounts=[
            VerifiedBankAccountInput(accountNumber="19034567890011", isVerified=True)
        ],
        mstWatchlist=[
            WatchlistItemInput(taxCode="0312456789", companyName="Công ty Ma", riskLevel="critical", reason="Bỏ trốn")
        ],
        existingInvoiceKeys=["0312456789|1C26TAA|INV-001"],
        existingDocHashes=["abc123"],
    )
    fields, lines = select_primary_invoice_fields(req.documents)
    findings = evaluate_fraud_shield(req, fields, lines)
    codes = {f.code for f in findings}
    assert codes == {
        "XML_PDF_TAMPER",
        "MISSING_DIGITAL_SIGNATURE",
        "VAT_FORMULA_MISMATCH",
        "MST_CHECKSUM_INVALID",
        "MST_WATCHLIST_HIT",
        "BANK_ACCOUNT_CHANGED",
        "DUPLICATE_INVOICE",
    }


def test_three_way_match_clean_tolerance_and_mismatch():
    po = PurchaseOrderInput(
        poNumber="PO-100",
        vendorTaxCode="0100109106",
        subtotalVnd=10000000,
        vatVnd=1000000,
        totalVnd=11000000,
        lineItems=[
            PurchaseOrderLineInput(
                id="po-l1",
                lineNo=1,
                description="Giấy in A4",
                unit="thùng",
                quantity=10,
                unitPriceVnd=1000000,
                lineTotalVnd=10000000,
            )
        ],
    )
    grn = GrnInput(
        grnNumber="GRN-100",
        lineItems=[
            GrnLineInput(id="grn-l1", poLineItemId="po-l1", lineNo=1, description="Giấy in A4", receivedQty=10)
        ],
    )

    # 1. Clean match
    xml_clean = ReconcileDocumentInput(
        documentId="d1",
        filename="inv.xml",
        docType="invoice_xml",
        xmlParsedFields=_sample_xml(),
    )
    req_clean = ReconcileBundleRequest(
        bundleId="b1",
        organizationId="o1",
        documents=[xml_clean],
        purchaseOrder=po,
        grn=grn,
        verifiedBankAccounts=[VerifiedBankAccountInput(accountNumber="19034567890011")],
    )
    f1, l1 = select_primary_invoice_fields(req_clean.documents)
    sem1 = [SemanticMatch(invoiceLineNo=1, poLineId="po-l1", poLineNo=1, grnLineId="grn-l1", similarityScore=0.95, status="matched", explanationVi="OK")]
    disc1, _ = evaluate_three_way_match(req_clean, f1, l1, sem1)
    assert disc1 == []
    rec1, over1, risk1 = classify_bundle_outcome(req_clean.documents, disc1, [])
    assert (rec1, over1, risk1) == ("proposed_approval", "matched", "low")

    # 2. Within tolerance (+1% unit price <= 2% tolerance, +110,000 VND total -> check amountToleranceVnd=150000)
    xml_tol = _sample_xml()
    xml_tol.lineItems[0].unitPriceVnd = 1010000
    xml_tol.lineItems[0].lineTotalVnd = 10100000
    xml_tol.subtotalVnd = 10100000
    xml_tol.vatAmountVnd = 1010000
    xml_tol.totalVnd = 11110000
    req_tol = ReconcileBundleRequest(
        bundleId="b2",
        organizationId="o1",
        documents=[ReconcileDocumentInput(documentId="d2", filename="inv.xml", docType="invoice_xml", xmlParsedFields=xml_tol)],
        purchaseOrder=po,
        grn=grn,
        tolerancePolicy=TolerancePolicyInput(priceTolerancePct=2.0, qtyTolerancePct=0.0, amountToleranceVnd=150000),
    )
    f2, l2 = select_primary_invoice_fields(req_tol.documents)
    disc2, _ = evaluate_three_way_match(req_tol, f2, l2, sem1)
    assert len(disc2) >= 1
    assert all(d.withinTolerance for d in disc2)
    rec2, over2, _ = classify_bundle_outcome(req_tol.documents, disc2, [])
    assert (rec2, over2) == ("proposed_approval", "tolerance_pass")

    # 3. Low-confidence scan unreviewed -> needs_review; once editedFields applied -> proposed_approval
    scan_doc = ReconcileDocumentInput(
        documentId="d3",
        filename="scan.png",
        docType="invoice_image",
        ocrFields={"invoiceNumber": "INV-001", "sellerTaxCode": "0100109106", "totalVnd": 11000000},
        lineItems=xml_clean.xmlParsedFields.lineItems,
        boundingBoxes=[
            OcrBoundingBox(id="b1", fieldKey="totalVnd", page=1, text="11,000,000", bbox=(0.1, 0.1, 0.2, 0.05), confidence=0.71, needsReview=True)
        ],
    )
    rec3, _, _ = classify_bundle_outcome([scan_doc], [], [])
    assert rec3 == "needs_review"

    scan_doc.editedFields = {"totalVnd": 11000000}
    assert classify_bundle_outcome([scan_doc], [], [])[0] == "needs_review"
    scan_doc.confirmedReviewKeys = ["totalVnd"]
    rec3_after, _, _ = classify_bundle_outcome([scan_doc], [], [])
    assert rec3_after == "proposed_approval"


def test_review_confirmation_is_scoped_and_threshold_is_not_rounded():
    doc = ReconcileDocumentInput(documentId="d1", filename="scan.png", docType="invoice_image",
        requiredReviewKeys=["totalVnd", "lineItems.1.quantity"], confirmedReviewKeys=["totalVnd"])
    assert classify_bundle_outcome([doc], [], [])[0] == "needs_review"
    doc.confirmedReviewKeys.append("lineItems.1.quantity")
    assert classify_bundle_outcome([doc], [], [])[0] == "proposed_approval"
    other = doc.model_copy(deep=True)
    other.documentId = "d2"
    other.confirmedReviewKeys = []
    assert classify_bundle_outcome([doc, other], [], [])[0] == "needs_review"
    legacy = ReconcileDocumentInput(documentId="d3", filename="x.png", docType="invoice_image", editedFields={"_reviewed": True},
        boundingBoxes=[OcrBoundingBox(id="x", fieldKey="totalVnd", page=1, text="1", bbox=(0,0,.1,.1), confidence=.84999, needsReview=False)])
    assert classify_bundle_outcome([legacy], [], [])[0] == "needs_review"
    legacy.boundingBoxes[0].confidence = .85
    assert classify_bundle_outcome([legacy], [], [])[0] == "proposed_approval"
    assert classify_bundle_outcome([legacy], [], [], .95)[0] == "needs_review"


def test_price_tolerance_boundary_and_independent_total_limit():
    po = PurchaseOrderInput(poNumber="PO", subtotalVnd=1000000, vatVnd=100000, totalVnd=1100000,
        lineItems=[PurchaseOrderLineInput(id="po1", lineNo=1, description="Giấy", quantity=10, unitPriceVnd=100000, lineTotalVnd=1000000)])
    grn = GrnInput(grnNumber="GRN", lineItems=[GrnLineInput(id="grn1", poLineItemId="po1", lineNo=1, description="Giấy", receivedQty=10)])
    sem = [SemanticMatch(invoiceLineNo=1, poLineId="po1", poLineNo=1, grnLineId="grn1", similarityScore=1, status="matched", explanationVi="OK")]
    for price, allowed in [(102999, True), (103000, True), (103001, False)]:
        xml = _sample_xml(total=1100000)
        xml.lineItems[0].unitPriceVnd = price
        req = ReconcileBundleRequest(bundleId="b", organizationId="o", documents=[ReconcileDocumentInput(documentId="d", filename="i.xml", docType="invoice_xml", xmlParsedFields=xml)], purchaseOrder=po, grn=grn, tolerancePolicy=TolerancePolicyInput(priceTolerancePct=3))
        fields, lines = select_primary_invoice_fields(req.documents)
        discrepancies, _ = evaluate_three_way_match(req, fields, lines, sem)
        assert next(d for d in discrepancies if d.code == "UNIT_PRICE_MISMATCH").withinTolerance is allowed
    req.documents[0].xmlParsedFields.totalVnd = 1150000
    fields, lines = select_primary_invoice_fields(req.documents)
    discrepancies, _ = evaluate_three_way_match(req, fields, lines, sem)
    assert next(d for d in discrepancies if d.code == "TOTAL_AMOUNT_MISMATCH").withinTolerance is True
    req.documents[0].xmlParsedFields.totalVnd += 1
    fields, lines = select_primary_invoice_fields(req.documents)
    discrepancies, _ = evaluate_three_way_match(req, fields, lines, sem)
    assert next(d for d in discrepancies if d.code == "TOTAL_AMOUNT_MISMATCH").withinTolerance is False
