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
        buyer_name="Công ty Cổ Phần Verune",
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


def test_parse_xml_xs_decimal_form2_and_adjustment_invoice():
    # 1. xs:decimal quantity 1.500 must parse as 1.5 (not 1500), with multi-rate VAT & MCCQT
    xml_decimal = """<?xml version="1.0" encoding="UTF-8"?>
    <HDon>
      <DLHDon>
        <TTChung>
          <KHMSHDon>1</KHMSHDon>
          <KHHDon>1C26TAA</KHHDon>
          <SHDon>00000201</SHDon>
          <NLap>2026-12-15</NLap>
          <DVTTe>VND</DVTTe>
        </TTChung>
        <NDHDon>
          <NBan><Ten>NCC Decimal</Ten><MST>0312456782</MST></NBan>
          <NMua><Ten>Verune</Ten><MST>0101245486</MST></NMua>
          <DSHHDVu>
            <HHDVu>
              <STT>1</STT>
              <THHDVu>Dịch vụ tư vấn</THHDVu>
              <DVTinh>giờ</DVTinh>
              <SLuong>1.500</SLuong>
              <DGia>2000000</DGia>
              <ThTien>3000000</ThTien>
              <TSuat>8%</TSuat>
              <TThue>240000</TThue>
            </HHDVu>
            <HHDVu>
              <STT>2</STT>
              <THHDVu>Bản quyền phần mềm</THHDVu>
              <DVTinh>gói</DVTinh>
              <SLuong>1</SLuong>
              <DGia>5000000</DGia>
              <ThTien>5000000</ThTien>
              <TSuat>10%</TSuat>
              <TThue>500000</TThue>
            </HHDVu>
          </DSHHDVu>
          <TToan>
            <THTTLTSuat>
              <LTSuat><TSuat>8%</TSuat><ThTien>3000000</ThTien><TThue>240000</TThue></LTSuat>
              <LTSuat><TSuat>10%</TSuat><ThTien>5000000</ThTien><TThue>500000</TThue></LTSuat>
            </THTTLTSuat>
            <TgTCThue>8000000</TgTCThue>
            <TgTThue>740000</TgTThue>
            <TgTTTBSo>8740000</TgTTTBSo>
          </TToan>
        </NDHDon>
      </DLHDon>
      <MCCQT>M1-26-00000201-99887766</MCCQT>
      <DSCKS><NBan><Signature><SignatureValue>SIG</SignatureValue><X509Certificate>CERT</X509Certificate></Signature></NBan><CQT><Signature><SignatureValue>CSIG</SignatureValue></Signature></CQT></DSCKS>
    </HDon>""".encode("utf-8")
    parsed_dec = parse_vn_einvoice_xml(xml_decimal)
    assert parsed_dec.lineItems[0].quantity == pytest.approx(1.5)
    assert parsed_dec.taxAuthorityCode == "M1-26-00000201-99887766"
    assert parsed_dec.signatureSellerSigned is True
    assert parsed_dec.signatureCqtSigned is True
    assert parsed_dec.vatFormulaValid is True

    # 2. Mẫu 2 (KHMSHDon=2) sales invoice without VAT must NOT fabricate 10% VAT
    xml_form2 = """<?xml version="1.0" encoding="UTF-8"?>
    <HDon>
      <DLHDon>
        <TTChung><KHMSHDon>2</KHMSHDon><KHHDon>2C26TBB</KHHDon><SHDon>00000202</SHDon><NLap>2026-12-16</NLap></TTChung>
        <NDHDon>
          <NBan><Ten>Hộ KD Mẫu 2</Ten><MST>0312456782</MST></NBan>
          <NMua><Ten>Verune</Ten><MST>0101245486</MST></NMua>
          <TToan><TgTTTBSo>5000000</TgTTTBSo></TToan>
        </NDHDon>
      </DLHDon>
    </HDon>""".encode("utf-8")
    parsed_f2 = parse_vn_einvoice_xml(xml_form2)
    assert parsed_f2.templateCode == "2"
    assert parsed_f2.vatRate == 0.0
    assert parsed_f2.vatAmountVnd == 0
    assert parsed_f2.subtotalVnd == 5_000_000
    assert parsed_f2.totalVnd == 5_000_000
    assert parsed_f2.vatFormulaValid is True

    # 3. Decree 123 Art. 19 negative adjustment invoice
    xml_adj = """<?xml version="1.0" encoding="UTF-8"?>
    <HDon>
      <DLHDon>
        <TTChung>
          <KHMSHDon>1</KHMSHDon><KHHDon>1C26TAA</KHHDon><SHDon>00000203</SHDon><NLap>2026-12-17</NLap>
          <TTHDLQuan><TCHDon>2</TCHDon></TTHDLQuan>
        </TTChung>
        <NDHDon>
          <NBan><Ten>NCC Điều Chỉnh</Ten><MST>0312456782</MST></NBan>
          <NMua><Ten>Verune</Ten><MST>0101245486</MST></NMua>
          <TToan><TgTCThue>-1000000</TgTCThue><TgTThue>-100000</TgTThue><TgTTTBSo>-1100000</TgTTTBSo></TToan>
        </NDHDon>
      </DLHDon>
    </HDon>""".encode("utf-8")
    parsed_adj = parse_vn_einvoice_xml(xml_adj)
    assert parsed_adj.isAdjustment is True
    assert parsed_adj.subtotalVnd == -1_000_000
    assert parsed_adj.vatAmountVnd == -100_000
    assert parsed_adj.totalVnd == -1_100_000
    assert parsed_adj.vatFormulaValid is True
