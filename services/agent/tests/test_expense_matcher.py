from __future__ import annotations

import base64

from app.reconciliation.document_extractor import extract_document, parse_invoice_text_fields
from app.reconciliation.expense_matcher import (
    ExpenseExpectedInput,
    ExpenseExtractedFields,
    ExpenseMatchRequest,
    match_expense_invoice,
)
from app.reconciliation.models import ExtractDocumentRequest


def test_parse_invoice_text_extracts_buyer_tax_code() -> None:
    text = """
    Số hóa đơn: 00001234
    Ký hiệu: 1C26TVR
    Ngày lập: 2026-12-24
    Đơn vị bán hàng: Công ty TNHH Thiết Bị Xanh
    MST: 0312456783
    Đơn vị mua hàng: Công ty CP Verune Demo
    MST: 0109998887
    Tiền hàng chưa thuế: 10.000.000
    Tiền thuế GTGT: 1.000.000
    Tổng cộng tiền thanh toán: 11.000.000
    """
    fields, _ = parse_invoice_text_fields(text)
    assert fields["invoiceNumber"] == "00001234"
    assert fields["invoiceSeries"] == "1C26TVR"
    assert fields["issueDate"] == "2026-12-24"
    assert fields["sellerTaxCode"] == "0312456783"
    assert fields["buyerTaxCode"] == "0109998887"
    assert fields["subtotalVnd"] == 10_000_000
    assert fields["vatAmountVnd"] == 1_000_000
    assert fields["totalVnd"] == 11_000_000


def test_xml_extraction_includes_all_8_core_fields() -> None:
    xml = """<?xml version="1.0" encoding="UTF-8"?>
    <HDon>
      <DLHDon>
        <TTChung>
          <KHHDon>1C26TVR</KHHDon>
          <SHDon>00000088</SHDon>
          <NLap>2026-12-24</NLap>
          <DVTTe>VND</DVTTe>
        </TTChung>
        <NDHDon>
          <NBan><Ten>Nhà cung cấp ABC</Ten><MST>0312456783</MST></NBan>
          <NMua><Ten>Công ty Verune</Ten><MST>0101234567</MST></NMua>
          <TToan>
            <TgTCThue>20000000</TgTCThue>
            <TgTThue>2000000</TgTThue>
            <TgTTTBSo>22000000</TgTTTBSo>
          </TToan>
        </NDHDon>
      </DLHDon>
      <DSCKS><Signature><SignatureValue>SIG</SignatureValue></Signature></DSCKS>
    </HDon>"""
    res = extract_document(
        ExtractDocumentRequest(
            filename="inv-88.xml",
            mimeType="application/xml",
            docType="invoice_xml",
            contentBase64=base64.b64encode(xml.encode("utf-8")).decode("ascii"),
        )
    )
    f = res.ocrFields
    assert f["invoiceNumber"] == "00000088"
    assert f["invoiceSeries"] == "1C26TVR"
    assert f["issueDate"] == "2026-12-24"
    assert f["sellerTaxCode"] == "0312456783"
    assert f["buyerTaxCode"] == "0101234567"
    assert f["subtotalVnd"] == 20_000_000
    assert f["vatAmountVnd"] == 2_000_000
    assert f["totalVnd"] == 22_000_000


def test_expense_matcher_exact_and_tolerance_pass() -> None:
    req = ExpenseMatchRequest(
        expected=ExpenseExpectedInput(
            expectedSubtotalVnd=10_000_000,
            expectedVatVnd=1_000_000,
            expectedTotalVnd=11_000_000,
            vendorTaxCode="0312456783",
            buyerTaxCode="0101234567",
        ),
        extracted=ExpenseExtractedFields(
            invoiceNumber="0001",
            invoiceSeries="1C26TVR",
            issueDate="2026-12-24",
            sellerTaxCode="0312456783",
            buyerTaxCode="0101234567",
            subtotalVnd=10_020_000,  # within 2% & 50.000đ
            vatAmountVnd=1_002_000,
            totalVnd=11_022_000,
        ),
    )
    res = match_expense_invoice(req)
    assert res.matchStatus == "matched"
    assert res.withinTolerance is True
    assert res.mismatchReasons == []
    assert res.fieldsChecked == 8


def test_expense_matcher_mismatch_and_fraud_shield() -> None:
    req = ExpenseMatchRequest(
        expected=ExpenseExpectedInput(
            expectedSubtotalVnd=10_000_000,
            expectedVatVnd=1_000_000,
            expectedTotalVnd=11_000_000,
            vendorTaxCode="0312456783",
            buyerTaxCode="0101234567",
        ),
        extracted=ExpenseExtractedFields(
            invoiceNumber="0002",
            invoiceSeries="1C26TVR",
            issueDate="2026-12-24",
            sellerTaxCode="0101234560",  # invalid checksum
            buyerTaxCode="9999999999",
            subtotalVnd=12_000_000,
            vatAmountVnd=1_000_000,
            totalVnd=15_000_000,  # formula mismatch too
        ),
        runFraudShield=True,
        hasDigitalSignature=False,
        watchlistTaxCodes=["0101234560"],
    )
    res = match_expense_invoice(req)
    assert res.matchStatus == "mismatch"
    codes = {r.code for r in res.mismatchReasons}
    assert {"SELLER_TAX_CODE_MISMATCH", "BUYER_TAX_CODE_MISMATCH", "TOTAL_MISMATCH"} <= codes
    fraud_codes = {f.code for f in res.fraudFindings}
    assert {"MST_CHECKSUM_INVALID", "MST_WATCHLIST_HIT", "VAT_FORMULA_MISMATCH", "MISSING_DIGITAL_SIGNATURE"} <= fraud_codes


def test_expense_matcher_tight_tolerance_and_required_buyer_mst() -> None:
    # 1B VND invoice with 10M VND discrepancy (1% <= 2% but > 50,000 VND cap) MUST FAIL
    large_req = ExpenseMatchRequest(
        expected=ExpenseExpectedInput(
            expectedSubtotalVnd=1_000_000_000,
            expectedVatVnd=100_000_000,
            expectedTotalVnd=1_100_000_000,
            vendorTaxCode="0312456782",
            buyerTaxCode="0101245486",
        ),
        extracted=ExpenseExtractedFields(
            invoiceNumber="0003",
            invoiceSeries="1C26TVR",
            issueDate="2026-12-24",
            sellerTaxCode="0312456782",
            buyerTaxCode="",  # missing buyer MST must also be flagged
            subtotalVnd=1_010_000_000,
            vatAmountVnd=100_000_000,
            totalVnd=1_110_000_000,
        ),
        runFraudShield=True,
        sha256="dup-hash",
        existingDocHashes=["dup-hash"],
    )
    res = match_expense_invoice(large_req)
    assert res.matchStatus == "mismatch"
    codes = {r.code for r in res.mismatchReasons}
    assert {"MISSING_BUYER_TAX_CODE", "SUBTOTAL_MISMATCH", "TOTAL_MISMATCH"} <= codes
    dup = next((f for f in res.fraudFindings if f.code == "DUPLICATE_INVOICE"), None)
    assert dup is not None and dup.severity == "critical"
