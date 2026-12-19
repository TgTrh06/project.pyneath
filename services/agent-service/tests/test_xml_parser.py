from __future__ import annotations

import pytest

from app.reconciliation.sample_generator import _build_nd123_xml
from app.reconciliation.xml_parser import parse_vn_einvoice_xml


def test_parse_valid_nd123_xml_with_signature():
    lines = [
        {
            "lineNo": 1,
            "sku": "SKU-01",
            "description": "Giấy in A4 Double A",
            "unit": "thùng",
            "quantity": 10,
            "unitPriceVnd": 450000,
            "vatRate": 10,
            "lineTotalVnd": 4500000,
            "vatAmountVnd": 450000,
        },
        {
            "lineNo": 2,
            "sku": "SKU-02",
            "description": "Hộp mực HP 85A",
            "unit": "hộp",
            "quantity": 2,
            "unitPriceVnd": 1100000,
            "vatRate": 10,
            "lineTotalVnd": 2200000,
            "vatAmountVnd": 220000,
        },
    ]
    xml_bytes = _build_nd123_xml(
        invoice_number="0000123",
        invoice_series="1C26TAA",
        issue_date="2026-12-10",
        seller_name="Công ty TNHH Thông Xanh",
        seller_tax_code="0100109106",
        seller_bank_account="19034567890011",
        seller_bank_name="Techcombank",
        buyer_name="Công ty Cổ Phần Pyneath",
        buyer_tax_code="0101245486",
        lines=lines,
        subtotal_vnd=6700000,
        vat_rate=10.0,
        vat_amount_vnd=670000,
        total_vnd=7370000,
        include_signature=True,
    )

    parsed = parse_vn_einvoice_xml(xml_bytes)
    assert parsed.invoiceNumber == "0000123"
    assert parsed.invoiceSeries == "1C26TAA"
    assert parsed.sellerTaxCode == "0100109106"
    assert parsed.sellerBankAccount == "19034567890011"
    assert parsed.subtotalVnd == 6700000
    assert parsed.vatAmountVnd == 670000
    assert parsed.totalVnd == 7370000
    assert parsed.hasDigitalSignature is True
    assert parsed.signatureValid is True
    assert parsed.vatFormulaValid is True
    assert len(parsed.lineItems) == 2
    assert parsed.lineItems[0].sku == "SKU-01"


def test_parse_xml_missing_signature_and_vat_tolerance():
    lines = [
        {
            "lineNo": 1,
            "description": "Thiết bị mạng",
            "unit": "bộ",
            "quantity": 1,
            "unitPriceVnd": 1000003,
            "vatRate": 10,
            "lineTotalVnd": 1000003,
            "vatAmountVnd": 100000,
        }
    ]
    # 1 VND rounding diff should pass <= 2 VND tolerance
    xml_ok_tol = _build_nd123_xml(
        invoice_number="0000124",
        invoice_series="1C26TAA",
        issue_date="2026-12-10",
        seller_name="Công ty ABC",
        seller_tax_code="0100109106",
        seller_bank_account="11223344",
        seller_bank_name="VCB",
        buyer_name="Buyer",
        buyer_tax_code="0101245486",
        lines=lines,
        subtotal_vnd=1000003,
        vat_rate=10.0,
        vat_amount_vnd=100001,
        total_vnd=1100004,
        include_signature=False,
    )
    parsed_tol = parse_vn_einvoice_xml(xml_ok_tol)
    assert parsed_tol.hasDigitalSignature is False
    assert parsed_tol.signatureValid is False
    assert parsed_tol.vatFormulaValid is True

    # 50,000 VND mismatch must fail vatFormulaValid
    xml_bad_vat = _build_nd123_xml(
        invoice_number="0000125",
        invoice_series="1C26TAA",
        issue_date="2026-12-10",
        seller_name="Công ty ABC",
        seller_tax_code="0100109106",
        seller_bank_account="11223344",
        seller_bank_name="VCB",
        buyer_name="Buyer",
        buyer_tax_code="0101245486",
        lines=lines,
        subtotal_vnd=1000000,
        vat_rate=10.0,
        vat_amount_vnd=150000,
        total_vnd=1150000,
        include_signature=True,
    )
    parsed_bad = parse_vn_einvoice_xml(xml_bad_vat)
    assert parsed_bad.vatFormulaValid is False


def test_parse_xml_errors_and_xxe_safety():
    with pytest.raises(ValueError):
        parse_vn_einvoice_xml(b"")

    with pytest.raises(ValueError):
        parse_vn_einvoice_xml(b"<HDon><unclosed></HDon>")

    xxe_payload = b"""<?xml version="1.0"?>
    <!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>
    <HDon><DLHDon><TTChung><SHDon>&xxe;</SHDon></TTChung><NDHDon><NBan><MST>0100109106</MST></NBan></NDHDon></DLHDon></HDon>"""
    with pytest.raises(ValueError):
        parse_vn_einvoice_xml(xxe_payload)
