from __future__ import annotations

import base64
import io
import unicodedata
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.reconciliation.document_extractor import extract_document, parse_invoice_text_fields
from app.reconciliation.graph import run_reconcile_pipeline, stream_reconcile_pipeline
from app.reconciliation.models import (
    ExtractDocumentRequest,
    GrnInput,
    GrnLineInput,
    LineItem,
    PurchaseOrderInput,
    PurchaseOrderLineInput,
    ReconcileBundleRequest,
    ReconcileDocumentInput,
    TolerancePolicyInput,
    VerifiedBankAccountInput,
    WatchlistItemInput,
    XmlParsedFields,
)
from app.reconciliation.reconciliation_engine import (
    evaluate_fraud_shield,
    evaluate_three_way_match,
    validate_vn_mst,
)
from app.reconciliation.sample_generator import _build_nd123_xml, get_scenarios
from app.reconciliation.xml_parser import parse_vn_einvoice_xml


def _make_xml_doc(
    *,
    inv_no: str = "INV-CHK-001",
    series: str = "1C26TAA",
    mst: str = "0100109106",
    bank: str = "19034567890011",
    description: str = "Giấy in A4 Double A",
    subtotal: int = 10000000,
    vat_rate: float = 10.0,
    vat_amount: int = 1000000,
    total: int = 11000000,
    qty: float = 10.0,
    price: int = 1000000,
    has_sig: bool = True,
    vat_valid: bool = True,
) -> ReconcileDocumentInput:
    line_total = int(round(qty * price))
    return ReconcileDocumentInput(
        documentId="doc-xml",
        filename="inv.xml",
        docType="invoice_xml",
        xmlParsedFields=XmlParsedFields(
            invoiceNumber=inv_no,
            invoiceSeries=series,
            issueDate="2026-12-10",
            sellerName="Công ty Kiểm thử Pyneath",
            sellerTaxCode=mst,
            sellerBankAccount=bank,
            subtotalVnd=subtotal,
            vatRate=vat_rate,
            vatAmountVnd=vat_amount,
            totalVnd=total,
            hasDigitalSignature=has_sig,
            signatureValid=has_sig,
            vatFormulaValid=vat_valid,
            lineItems=[
                LineItem(
                    lineNo=1,
                    description=description,
                    unit="thùng",
                    quantity=qty,
                    unitPriceVnd=price,
                    vatRate=vat_rate,
                    vatAmountVnd=vat_amount,
                    lineTotalVnd=line_total,
                )
            ],
        ),
        sha256="xml-hash-1",
    )


# ---------------------------------------------------------------------------
# 1. XML & XXE Boundaries
# ---------------------------------------------------------------------------


def test_xml_xxe_and_billion_laughs_after_4096_bytes_rejected():
    padding = b"<!-- " + b"A" * 4200 + b" -->\n"
    xxe_payload = (
        b'<?xml version="1.0" encoding="UTF-8"?>\n'
        + padding
        + b'<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>\n'
        + b"<HDon><DLHDon><TTChung><SHDon>&xxe;</SHDon></TTChung>"
        + b"<NDHDon><NBan><MST>0100109106</MST></NBan></NDHDon></DLHDon></HDon>"
    )
    with pytest.raises(ValueError, match="DTD|ENTITY"):
        parse_vn_einvoice_xml(xxe_payload)

    billion_laughs = (
        b'<?xml version="1.0" encoding="UTF-8"?>\n'
        + padding
        + b"""<!DOCTYPE lolz [
  <!ENTITY lol "lol">
  <!ENTITY lol2 "&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;&lol;">
  <!ENTITY lol3 "&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;&lol2;">
]>
<HDon><DLHDon><TTChung><SHDon>&lol3;</SHDon></TTChung><NDHDon><NBan><MST>0100109106</MST></NBan></NDHDon></DLHDon></HDon>"""
    )
    with pytest.raises(ValueError, match="DTD|ENTITY"):
        parse_vn_einvoice_xml(billion_laughs)


def test_xml_utf16_doctype_rejected():
    utf16_xxe = (
        '<?xml version="1.0" encoding="UTF-16"?>'
        '<!DOCTYPE foo [<!ENTITY xxe "pwned">]>'
        "<HDon><DLHDon><TTChung><SHDon>&xxe;</SHDon></TTChung>"
        "<NDHDon><NBan><MST>0100109106</MST></NBan></NDHDon></DLHDon></HDon>"
    ).encode("utf-16")
    with pytest.raises(ValueError):
        parse_vn_einvoice_xml(utf16_xxe)


def test_xml_vat_rounding_boundary_vs_mismatch_and_line_rate_cheat():
    def _build_vat_xml(vat_amt: int, total_amt: int, line_vat: int | None = None) -> bytes:
        tthue_tag = f"<TThue>{line_vat}</TThue>" if line_vat is not None else ""
        return f"""<?xml version="1.0" encoding="UTF-8"?>
<HDon><DLHDon><TTChung><SHDon>001</SHDon><KHHDon>1C26TAA</KHHDon><NLap>2026-12-10</NLap></TTChung>
<NDHDon><NBan><Ten>Công ty Việt Nam</Ten><MST>0101245486</MST></NBan>
<DSHHDVu><HHDVu><STT>1</STT><THHDVu>Thiết bị văn phòng</THHDVu><DVTinh>cái</DVTinh><SLuong>1</SLuong><DGia>1000000</DGia><TSuat>10%</TSuat><ThTien>1000000</ThTien>{tthue_tag}</HHDVu></DSHHDVu>
<TToan><TgTCThue>1000000</TgTCThue><TgTThue>{vat_amt}</TgTThue><TgTTTBSo>{total_amt}</TgTTTBSo></TToan>
</NDHDon></DLHDon></HDon>""".encode("utf-8")

    # 2 VND rounding boundary passes
    assert parse_vn_einvoice_xml(_build_vat_xml(100002, 1100002)).vatFormulaValid is True
    # 3 VND VAT mismatch fails
    assert parse_vn_einvoice_xml(_build_vat_xml(100003, 1100003)).vatFormulaValid is False
    # Fraudulent 50% VAT echoed into both <TThue> and <TgTThue> despite TSuat=10% MUST fail
    assert parse_vn_einvoice_xml(_build_vat_xml(500000, 1500000, line_vat=500000)).vatFormulaValid is False


def test_xml_negative_quantities_and_negative_totals_rejected_or_flagged():
    xml_neg_qty = _build_nd123_xml(
        invoice_number="NEG-1",
        invoice_series="1C26TAA",
        issue_date="2026-12-10",
        seller_name="NCC",
        seller_tax_code="0101245486",
        seller_bank_account="123456",
        seller_bank_name="VCB",
        buyer_name="Buyer",
        buyer_tax_code="0101245486",
        lines=[
            {
                "lineNo": 1,
                "description": "Item",
                "unit": "cái",
                "quantity": -2,
                "unitPriceVnd": 100000,
                "vatRate": 10,
                "lineTotalVnd": 200000,
                "vatAmountVnd": 20000,
            }
        ],
        subtotal_vnd=200000,
        vat_rate=10.0,
        vat_amount_vnd=20000,
        total_vnd=220000,
    )
    with pytest.raises(ValueError):
        parse_vn_einvoice_xml(xml_neg_qty)

    # Negative totals on XML without line items must not silently pass VAT/tamper/total checks
    xml_neg_tot = _build_nd123_xml(
        invoice_number="NEG-2",
        invoice_series="1C26TAA",
        issue_date="2026-12-10",
        seller_name="NCC",
        seller_tax_code="0101245486",
        seller_bank_account="123456",
        seller_bank_name="VCB",
        buyer_name="Buyer",
        buyer_tax_code="0101245486",
        lines=[],
        subtotal_vnd=-1000000,
        vat_rate=10.0,
        vat_amount_vnd=-100000,
        total_vnd=-1100000,
    )
    with pytest.raises(ValueError):
        parse_vn_einvoice_xml(xml_neg_tot)


def test_vietnamese_utf8_diacritics_nfc_and_nfd_extraction():
    nfc_text = (
        "Số hóa đơn: INV-VN-2026\n"
        "Ký hiệu: 1C26TAA\n"
        "Ngày lập: 2026-12-10\n"
        "Đơn vị bán: Công ty TNHH Thiết Bị Rừng Thông Việt Nam\n"
        "MST: 0101245486\n"
        "Số tài khoản: 19034567890011\n"
        "1 | Giấy in A4 Đặc Biệt | thùng | 10 | 450,000 | 4,500,000\n"
        "Cộng tiền hàng: 4,500,000\n"
        "Thuế suất GTGT: 10%\n"
        "Tiền thuế GTGT: 450,000\n"
        "Tổng cộng tiền thanh toán: 4,950,000\n"
    )
    nfd_text = unicodedata.normalize("NFD", nfc_text)
    fields_nfc, lines_nfc = parse_invoice_text_fields(nfc_text)
    fields_nfd, lines_nfd = parse_invoice_text_fields(nfd_text)

    assert fields_nfc["invoiceNumber"] == "INV-VN-2026"
    assert fields_nfc["totalVnd"] == 4950000
    assert len(lines_nfc) == 1

    assert fields_nfd.get("invoiceNumber") == "INV-VN-2026"
    assert fields_nfd.get("totalVnd") == 4950000
    assert len(lines_nfd) == 1


# ---------------------------------------------------------------------------
# 2. VN MST Checksum & BEC Edge Cases
# ---------------------------------------------------------------------------


def test_official_vn_mst_checksum_10_and_13_digits_and_formatting():
    # Official VN MST weights (31, 29, 23, 19, 17, 13, 7, 5, 3):
    # 0100109106 (Viettel Group): 0*31+1*29+0*23+0*19+1*17+0*13+9*7+1*5+0*3 = 114 -> 114%11=4 -> 10-4=6
    assert validate_vn_mst("0100109106") is True
    assert validate_vn_mst("0100109106-001") is True
    assert validate_vn_mst(" 0100109106 - 001 ") is True
    assert validate_vn_mst("0100684378") is True  # VNPT
    assert validate_vn_mst("0101245486") is True  # Vingroup

    # Invalid check digits & invalid branch
    assert validate_vn_mst("0100109105") is False
    assert validate_vn_mst("0312345678-001") is False
    assert validate_vn_mst("0312345673-001") is True
    assert validate_vn_mst("0100109106-000") is False


def test_bec_shield_unverified_vs_verified_secondary_and_watchlist_normalization():
    doc = _make_xml_doc(mst=" 0101245486 - 002 ", bank="9999-8888-7777")
    fields = doc.xmlParsedFields.model_dump()

    # 1. Watchlist normalization across branch & whitespace
    req_watch = ReconcileBundleRequest(
        bundleId="b-w",
        organizationId="org",
        documents=[doc],
        mstWatchlist=[
            WatchlistItemInput(taxCode="0101245486-001", riskLevel="high", reason="Chi nhánh rủi ro")
        ],
    )
    assert any(f.code == "MST_WATCHLIST_HIT" for f in evaluate_fraud_shield(req_watch, fields, doc.xmlParsedFields.lineItems))

    # 2. Verified secondary account (different formatting) -> allowed
    req_ver_sec = ReconcileBundleRequest(
        bundleId="b-vsec",
        organizationId="org",
        documents=[doc],
        verifiedBankAccounts=[
            VerifiedBankAccountInput(accountNumber="19034567890011", isVerified=True, isPrimary=True),
            VerifiedBankAccountInput(accountNumber="9999 8888 7777", isVerified=True, isPrimary=False),
        ],
    )
    assert not any(f.code == "BANK_ACCOUNT_CHANGED" for f in evaluate_fraud_shield(req_ver_sec, fields, doc.xmlParsedFields.lineItems))

    # 3. Unverified secondary account when primary exists -> BANK_ACCOUNT_CHANGED
    req_unver_sec = ReconcileBundleRequest(
        bundleId="b-usec",
        organizationId="org",
        documents=[doc],
        verifiedBankAccounts=[
            VerifiedBankAccountInput(accountNumber="19034567890011", isVerified=True, isPrimary=True),
            VerifiedBankAccountInput(accountNumber="999988887777", isVerified=False, isPrimary=False),
        ],
    )
    assert any(f.code == "BANK_ACCOUNT_CHANGED" for f in evaluate_fraud_shield(req_unver_sec, fields, doc.xmlParsedFields.lineItems))

    # 4. Vendor has ONLY unverified bank accounts on file -> MUST STILL flag BANK_ACCOUNT_CHANGED!
    req_only_unver = ReconcileBundleRequest(
        bundleId="b-only-unver",
        organizationId="org",
        documents=[doc],
        verifiedBankAccounts=[
            VerifiedBankAccountInput(accountNumber="19034567890011", isVerified=False, isPrimary=True),
        ],
    )
    assert any(f.code == "BANK_ACCOUNT_CHANGED" for f in evaluate_fraud_shield(req_only_unver, fields, doc.xmlParsedFields.lineItems))


# ---------------------------------------------------------------------------
# 3. XML-vs-PDF Tamper, 3-Way Tolerance Boundaries & Duplicate vs v1->v2
# ---------------------------------------------------------------------------


def test_xml_vs_pdf_tamper_string_amounts_and_offsetting_lines():
    xml_doc = ReconcileDocumentInput(
        documentId="x1",
        filename="inv.xml",
        docType="invoice_xml",
        xmlParsedFields=XmlParsedFields(
            invoiceNumber="INV-T",
            invoiceSeries="1C26TAA",
            issueDate="2026-12-10",
            sellerName="NCC",
            sellerTaxCode="0101245486",
            sellerBankAccount="19034567890011",
            subtotalVnd=10000000,
            vatRate=10.0,
            vatAmountVnd=1000000,
            totalVnd=11000000,
            hasDigitalSignature=True,
            signatureValid=True,
            vatFormulaValid=True,
            lineItems=[
                LineItem(lineNo=1, description="A", quantity=10, unitPriceVnd=500000, vatAmountVnd=500000, lineTotalVnd=5000000),
                LineItem(lineNo=2, description="B", quantity=10, unitPriceVnd=500000, vatAmountVnd=500000, lineTotalVnd=5000000),
            ],
        ),
    )

    # String totalVnd in ocrFields must not bypass tamper detection
    pdf_str = ReconcileDocumentInput(
        documentId="p1",
        filename="tamper_str.pdf",
        docType="invoice_pdf",
        ocrFields={"totalVnd": "99000000"},
    )
    f_str = evaluate_fraud_shield(
        ReconcileBundleRequest(bundleId="t1", organizationId="o", documents=[xml_doc, pdf_str]),
        xml_doc.xmlParsedFields.model_dump(),
        xml_doc.xmlParsedFields.lineItems,
    )
    assert any(f.code == "XML_PDF_TAMPER" for f in f_str)

    # Offsetting line tamper (+4M / -4M keeping sum=10M) must still trigger XML_PDF_TAMPER
    pdf_offset = ReconcileDocumentInput(
        documentId="p2",
        filename="tamper_lines.pdf",
        docType="invoice_pdf",
        ocrFields={"totalVnd": 11000000, "subtotalVnd": 10000000},
        lineItems=[
            LineItem(lineNo=1, description="A", quantity=10, unitPriceVnd=900000, vatAmountVnd=900000, lineTotalVnd=9000000),
            LineItem(lineNo=2, description="B", quantity=10, unitPriceVnd=100000, vatAmountVnd=100000, lineTotalVnd=1000000),
        ],
    )
    f_off = evaluate_fraud_shield(
        ReconcileBundleRequest(bundleId="t2", organizationId="o", documents=[xml_doc, pdf_offset]),
        xml_doc.xmlParsedFields.model_dump(),
        xml_doc.xmlParsedFields.lineItems,
    )
    assert any(f.code == "XML_PDF_TAMPER" for f in f_off)


def test_three_way_match_exact_tolerance_boundaries():
    po = PurchaseOrderInput(
        poNumber="PO-TOL",
        vendorTaxCode="0101245486",
        subtotalVnd=10000000,
        vatVnd=1000000,
        totalVnd=11000000,
        lineItems=[
            PurchaseOrderLineInput(
                id="p1",
                lineNo=1,
                description="Item A",
                quantity=100,
                unitPriceVnd=100000,
                lineTotalVnd=10000000,
            )
        ],
    )
    grn = GrnInput(
        grnNumber="GRN-TOL",
        lineItems=[GrnLineInput(id="g1", poLineItemId="p1", lineNo=1, description="Item A", receivedQty=100)],
    )

    def _run(qty: float, price: int, total: int, qtol: float, ptol: float, atol: int):
        sub = int(round(qty * price))
        doc = _make_xml_doc(
            mst="0101245486",
            description="Item A",
            qty=qty,
            price=price,
            subtotal=sub,
            vat_amount=total - sub,
            total=total,
        )
        return run_reconcile_pipeline(
            ReconcileBundleRequest(
                bundleId="tol",
                organizationId="org",
                documents=[doc],
                purchaseOrder=po,
                grn=grn,
                tolerancePolicy=TolerancePolicyInput(
                    qtyTolerancePct=qtol,
                    priceTolerancePct=ptol,
                    amountToleranceVnd=atol,
                ),
                allowLiveLlm=False,
            )
        )

    assert _run(100, 102000, 11220000, 0.0, 2.0, 220000).recommendedStatus == "proposed_approval"
    assert _run(100, 102001, 11220110, 0.0, 2.0, 300000).recommendedStatus == "discrepancy"
    assert _run(105, 100000, 11550000, 5.0, 0.0, 550000).recommendedStatus == "proposed_approval"
    assert _run(105.01, 100000, 11551100, 5.0, 0.0, 600000).recommendedStatus == "discrepancy"
    assert _run(100, 100000, 11050000, 0.0, 0.0, 50000).recommendedStatus == "proposed_approval"
    assert _run(100, 100000, 11050001, 0.0, 0.0, 50000).recommendedStatus == "discrepancy"


def test_duplicate_invoice_key_vs_same_lineage_v1_to_v2():
    doc = _make_xml_doc(mst="0101245486", inv_no="INV-DUP-1", series="1C26TAA")
    # Cross-bundle duplicate
    res_dup = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="b2",
            organizationId="org",
            documents=[doc],
            existingInvoiceKeys=["0101245486|1C26TAA|INV-DUP-1"],
            allowLiveLlm=False,
        )
    )
    assert any(f.code == "DUPLICATE_INVOICE" for f in res_dup.fraudFindings)

    # Same-lineage v1 -> v2 (API excludes own lineage keys/hashes)
    res_v2 = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="b1-v2",
            organizationId="org",
            documents=[doc],
            existingInvoiceKeys=[],
            existingDocHashes=[],
            allowLiveLlm=False,
        )
    )
    assert not any(f.code == "DUPLICATE_INVOICE" for f in res_v2.fraudFindings)


# ---------------------------------------------------------------------------
# 4. Sample Generator S4 Scanned PDF Fallback & S6 ZIP End-to-End
# ---------------------------------------------------------------------------


def test_s4_scanned_pdf_fallback_triggers_needs_review():
    s4_pdf = get_scenarios()["S4_SCANNED_LOW_CONFIDENCE"].files["INV-2026-0004-scan.pdf"]
    ext = extract_document(
        ExtractDocumentRequest(
            filename=s4_pdf.filename,
            mimeType=s4_pdf.mimeType,
            docType=s4_pdf.docType,
            contentBase64=base64.b64encode(s4_pdf.content).decode("ascii"),
        )
    )
    assert ext.ocrFields.get("invoiceNumber") == "INV-2026-0004"
    assert any(b.needsReview and b.confidence < 0.85 for b in ext.boundingBoxes)

    res = run_reconcile_pipeline(
        ReconcileBundleRequest(
            bundleId="s4-pdf",
            organizationId="org",
            documents=[
                ReconcileDocumentInput(
                    documentId="s4-pdf",
                    filename=s4_pdf.filename,
                    docType=s4_pdf.docType,
                    ocrFields=ext.ocrFields,
                    lineItems=ext.lineItems,
                    boundingBoxes=ext.boundingBoxes,
                )
            ],
            allowLiveLlm=False,
        )
    )
    assert res.recommendedStatus == "needs_review"


def test_s6_zip_all_entries_extract_and_stream_cleanly():
    s6_zip = get_scenarios()["S6_SEMANTIC_BUNDLED_ZIP"].files["bundle-S6-semantic.zip"].content
    extracted_docs = []
    with zipfile.ZipFile(io.BytesIO(s6_zip), "r") as zf:
        for name in zf.namelist():
            content = zf.read(name)
            doc_type = (
                "invoice_xml"
                if name.endswith(".xml")
                else ("po_pdf" if name.startswith("PO-") else ("delivery_note" if name.startswith("DN-") else "invoice_pdf"))
            )
            mime_type = "application/xml" if name.endswith(".xml") else "application/pdf"
            ext = extract_document(
                ExtractDocumentRequest(
                    filename=name,
                    mimeType=mime_type,
                    docType=doc_type,
                    contentBase64=base64.b64encode(content).decode("ascii"),
                )
            )
            assert ext.lineItems, f"{name} extracted 0 line items"
            extracted_docs.append((name, ext))

    inv_xml_ext = next(ext for name, ext in extracted_docs if name == "INV-2026-0006.xml")
    po_ext = next(ext for name, ext in extracted_docs if name == "PO-2026-006.pdf")

    po = PurchaseOrderInput(
        poNumber="PO-2026-006",
        vendorTaxCode=po_ext.ocrFields["sellerTaxCode"],
        subtotalVnd=po_ext.ocrFields["subtotalVnd"],
        vatVnd=po_ext.ocrFields["vatAmountVnd"],
        totalVnd=po_ext.ocrFields["totalVnd"],
        lineItems=[
            PurchaseOrderLineInput(
                id=f"po-{li.lineNo}",
                lineNo=li.lineNo,
                description=li.description,
                unit=li.unit,
                quantity=li.quantity,
                unitPriceVnd=li.unitPriceVnd,
                lineTotalVnd=li.lineTotalVnd,
            )
            for li in po_ext.lineItems
        ],
    )
    grn = GrnInput(
        grnNumber="GRN-2026-006",
        lineItems=[
            GrnLineInput(
                id=f"grn-{li.lineNo}",
                poLineItemId=f"po-{li.lineNo}",
                lineNo=li.lineNo,
                description=li.description,
                receivedQty=li.quantity,
            )
            for li in po_ext.lineItems
        ],
    )
    req = ReconcileBundleRequest(
        bundleId="s6-zip",
        organizationId="org",
        documents=[
            ReconcileDocumentInput(
                documentId="s6-xml",
                filename="INV-2026-0006.xml",
                docType="invoice_xml",
                xmlParsedFields=inv_xml_ext.xmlParsedFields,
                lineItems=inv_xml_ext.lineItems,
            )
        ],
        purchaseOrder=po,
        grn=grn,
        allowLiveLlm=False,
    )
    events = list(stream_reconcile_pipeline(req))
    assert events[-1][0] == "done"
    assert events[-1][1]["result"]["overallStatus"] == "matched"
