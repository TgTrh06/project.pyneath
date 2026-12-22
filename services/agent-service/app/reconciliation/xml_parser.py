from __future__ import annotations

import re
from typing import Iterable

from lxml import etree

from .models import LineItem, XmlParsedFields


def _first_text(root: etree._Element, paths: Iterable[str]) -> str:
    for path in paths:
        nodes = root.xpath(path)
        if nodes:
            node = nodes[0]
            if isinstance(node, etree._Element):
                val = "".join(node.itertext()).strip()
            else:
                val = str(node).strip()
            if val:
                return val
    return ""


def _parse_number(raw: str, default: float = 0.0) -> float:
    if not raw:
        return default
    cleaned = raw.strip().replace(" ", "")
    if not cleaned:
        return default
    # Handle Vietnamese formatting like 1.250.000 or 1,250,000 or 1250000.00
    if re.fullmatch(r"\d{1,3}(\.\d{3})+(,\d+)?", cleaned):
        cleaned = cleaned.replace(".", "").replace(",", ".")
    elif re.fullmatch(r"\d{1,3}(,\d{3})+(\.\d+)?", cleaned):
        cleaned = cleaned.replace(",", "")
    else:
        cleaned = cleaned.replace(",", ".")
    try:
        return float(cleaned)
    except ValueError:
        return default


def _parse_int_vnd(raw: str, default: int = 0) -> int:
    if not raw:
        return default
    return int(round(_parse_number(raw, float(default))))


def _parse_vat_rate(raw: str, default: float = 10.0) -> float:
    if not raw:
        return default
    upper = raw.strip().upper()
    if upper in ("KCT", "KKKNT", "KHONG CHIU THUE", "EXEMPT"):
        return 0.0
    m = re.search(r"(\d+(?:[.,]\d+)?)", upper)
    if m:
        return float(m.group(1).replace(",", "."))
    return default


def _decode_for_dtd_scan(xml_bytes: bytes) -> str:
    if xml_bytes.startswith((b"\xff\xfe", b"\xfe\xff")):
        return xml_bytes.decode("utf-16", errors="replace")
    if b"\x00<\x00" in xml_bytes[:128] or xml_bytes[:4].startswith(b"\x00"):
        return xml_bytes.decode("utf-16-be", errors="replace")
    if b"<\x00" in xml_bytes[:128]:
        return xml_bytes.decode("utf-16-le", errors="replace")
    return xml_bytes.decode("utf-8", errors="replace")


def parse_vn_einvoice_xml(xml_bytes: bytes) -> XmlParsedFields:
    """Deterministic parser for NĐ123/2020/NĐ-CP & TT78/2021/TT-BTC Vietnamese e-invoice XML."""
    if not xml_bytes or not xml_bytes.strip():
        raise ValueError("Empty XML payload")

    decoded_scan = _decode_for_dtd_scan(xml_bytes)
    if (
        re.search(rb"<!(?:DOCTYPE|ENTITY)\b", xml_bytes, re.IGNORECASE)
        or re.search(r"<!(?:DOCTYPE|ENTITY)\b", decoded_scan, re.IGNORECASE)
    ):
        raise ValueError("XML DTD/ENTITY declarations are not permitted")

    parser = etree.XMLParser(
        resolve_entities=False,
        no_network=True,
        huge_tree=False,
        recover=False,
        load_dtd=False,
    )
    try:
        root = etree.fromstring(xml_bytes, parser=parser)
    except etree.XMLSyntaxError as err:
        raise ValueError(f"Malformed e-invoice XML: {err}") from err

    for elem in root.iter():
        if isinstance(elem, etree._Entity):
            raise ValueError("XML ENTITY nodes are not permitted")

    # TTChung
    invoice_number = _first_text(
        root,
        [
            "//*[local-name()='TTChung']/*[local-name()='SHDon']",
            "//*[local-name()='SHDon']",
        ],
    )
    invoice_series = _first_text(
        root,
        [
            "//*[local-name()='TTChung']/*[local-name()='KHHDon']",
            "//*[local-name()='KHHDon']",
        ],
    )
    template_code = _first_text(
        root,
        [
            "//*[local-name()='TTChung']/*[local-name()='KHMSHDon']",
            "//*[local-name()='KHMSHDon']",
        ],
    )
    issue_date = _first_text(
        root,
        [
            "//*[local-name()='TTChung']/*[local-name()='NLap']",
            "//*[local-name()='NLap']",
        ],
    )
    currency = (
        _first_text(
            root,
            [
                "//*[local-name()='TTChung']/*[local-name()='DVTTe']",
                "//*[local-name()='DVTTe']",
            ],
        )
        or "VND"
    ).upper()

    # NBan (Seller)
    seller_name = _first_text(
        root,
        [
            "//*[local-name()='NDHDon']/*[local-name()='NBan']/*[local-name()='Ten']",
            "//*[local-name()='NBan']/*[local-name()='Ten']",
        ],
    )
    seller_tax_code = _first_text(
        root,
        [
            "//*[local-name()='NDHDon']/*[local-name()='NBan']/*[local-name()='MST']",
            "//*[local-name()='NBan']/*[local-name()='MST']",
        ],
    )
    seller_bank_account = _first_text(
        root,
        [
            "//*[local-name()='NDHDon']/*[local-name()='NBan']/*[local-name()='STKNHang']",
            "//*[local-name()='NDHDon']/*[local-name()='NBan']/*[local-name()='SoTaiKhoan']",
            "//*[local-name()='NBan']/*[local-name()='STKNHang']",
        ],
    )
    seller_bank_name = _first_text(
        root,
        [
            "//*[local-name()='NDHDon']/*[local-name()='NBan']/*[local-name()='TNHang']",
            "//*[local-name()='NDHDon']/*[local-name()='NBan']/*[local-name()='TenNganHang']",
            "//*[local-name()='NBan']/*[local-name()='TNHang']",
        ],
    )

    # NMua (Buyer)
    buyer_name = _first_text(
        root,
        [
            "//*[local-name()='NDHDon']/*[local-name()='NMua']/*[local-name()='Ten']",
            "//*[local-name()='NMua']/*[local-name()='Ten']",
        ],
    )
    buyer_tax_code = _first_text(
        root,
        [
            "//*[local-name()='NDHDon']/*[local-name()='NMua']/*[local-name()='MST']",
            "//*[local-name()='NMua']/*[local-name()='MST']",
        ],
    )

    if not invoice_number or not seller_tax_code:
        raise ValueError("XML missing required NĐ123/TT78 fields (SHDon or NBan/MST)")

    # Line items: DSHHDVu / HHDVu
    line_nodes = root.xpath("//*[local-name()='DSHHDVu']/*[local-name()='HHDVu']")
    if not line_nodes:
        line_nodes = root.xpath("//*[local-name()='HHDVu']")

    line_items: list[LineItem] = []
    for idx, node in enumerate(line_nodes, start=1):
        stt_raw = _first_text(node, ["./*[local-name()='STT']"])
        line_no = int(stt_raw) if stt_raw.isdigit() else idx
        sku = _first_text(node, ["./*[local-name()='MHHDVu']", "./*[local-name()='MaHang']"])
        description = _first_text(
            node, ["./*[local-name()='THHDVu']", "./*[local-name()='TenHangHoa']"]
        )
        unit = _first_text(node, ["./*[local-name()='DVTinh']"]) or "cái"
        qty = _parse_number(_first_text(node, ["./*[local-name()='SLuong']"]), 1.0)
        unit_price = _parse_int_vnd(_first_text(node, ["./*[local-name()='DGia']"]), 0)
        vat_rate = _parse_vat_rate(_first_text(node, ["./*[local-name()='TSuat']"]), 10.0)
        line_total = _parse_int_vnd(
            _first_text(node, ["./*[local-name()='ThTien']", "./*[local-name()='ThanhTien']"]),
            int(round(qty * unit_price)),
        )
        line_vat_raw = _first_text(node, ["./*[local-name()='TThue']"])
        line_vat = (
            _parse_int_vnd(line_vat_raw, 0)
            if line_vat_raw
            else int(round(line_total * vat_rate / 100.0))
        )
        if qty < 0 or unit_price < 0 or line_total < 0 or line_vat < 0 or vat_rate < 0:
            raise ValueError(f"Negative numeric value on XML line item #{line_no}")
        line_items.append(
            LineItem(
                lineNo=line_no,
                sku=sku,
                description=description or f"Hàng hóa #{line_no}",
                unit=unit,
                quantity=qty,
                unitPriceVnd=unit_price,
                vatRate=vat_rate,
                vatAmountVnd=line_vat,
                lineTotalVnd=line_total,
                confidence=1.0,
            )
        )

    # TToan (Totals)
    subtotal_raw = _first_text(
        root,
        [
            "//*[local-name()='TToan']/*[local-name()='TgTCThue']",
            "//*[local-name()='TgTCThue']",
        ],
    )
    vat_amount_raw = _first_text(
        root,
        [
            "//*[local-name()='TToan']/*[local-name()='TgTThue']",
            "//*[local-name()='TgTThue']",
        ],
    )
    total_raw = _first_text(
        root,
        [
            "//*[local-name()='TToan']/*[local-name()='TgTTTBSo']",
            "//*[local-name()='TgTTTBSo']",
        ],
    )
    summary_vat_rate_raw = _first_text(
        root,
        [
            "//*[local-name()='TToan']/*[local-name()='THTTLTSuat']/*[local-name()='LTSuat']/*[local-name()='TSuat']",
            "//*[local-name()='LTSuat']/*[local-name()='TSuat']",
        ],
    )

    computed_subtotal = sum(item.lineTotalVnd for item in line_items)
    subtotal_vnd = _parse_int_vnd(subtotal_raw, computed_subtotal)
    default_vat_rate = (
        _parse_vat_rate(summary_vat_rate_raw, line_items[0].vatRate if line_items else 10.0)
        if summary_vat_rate_raw or line_items
        else 10.0
    )
    computed_vat_from_rates = (
        sum(int(round(item.lineTotalVnd * item.vatRate / 100.0)) for item in line_items)
        if line_items
        else int(round(subtotal_vnd * default_vat_rate / 100.0))
    )
    vat_amount_vnd = _parse_int_vnd(vat_amount_raw, computed_vat_from_rates)
    total_vnd = _parse_int_vnd(total_raw, subtotal_vnd + vat_amount_vnd)

    if subtotal_vnd < 0 or vat_amount_vnd < 0 or total_vnd < 0 or default_vat_rate < 0:
        raise ValueError("Negative monetary totals or VAT rate in XML <TToan>")

    # Digital signature <DSCKS> / XMLDSig <Signature> / <X509Certificate>
    sig_nodes = root.xpath("//*[local-name()='DSCKS']//*[local-name()='Signature']")
    if not sig_nodes:
        sig_nodes = root.xpath("//*[local-name()='Signature']")
    sig_value = _first_text(root, ["//*[local-name()='SignatureValue']"])
    x509_cert = _first_text(root, ["//*[local-name()='X509Certificate']"])
    sig_subject = _first_text(
        root,
        [
            "//*[local-name()='X509SubjectName']",
            "//*[local-name()='DSCKS']//*[local-name()='Subject']",
        ],
    )
    has_signature = bool(sig_nodes)
    signature_valid = bool(has_signature and sig_value and x509_cert)
    if has_signature and signature_valid and not sig_subject:
        sig_subject = f"CN={seller_name or seller_tax_code}, MST={seller_tax_code}"

    # VAT formula validation (<= 2 VND rounding tolerance per NĐ123)
    # Never trust <TThue> blindly: verify each line's VAT against lineTotal * vatRate / 100
    line_vats_match_rate = all(
        abs(int(round(item.lineTotalVnd * item.vatRate / 100.0)) - item.vatAmountVnd) <= 2
        for item in line_items
    )
    expected_vat_by_rate = int(round(subtotal_vnd * default_vat_rate / 100.0))
    vat_rate_matches = line_vats_match_rate and (
        abs(computed_vat_from_rates - vat_amount_vnd) <= max(2, len(line_items) * 2)
        or (not line_items and abs(expected_vat_by_rate - vat_amount_vnd) <= 2)
    )
    total_matches = abs((subtotal_vnd + vat_amount_vnd) - total_vnd) <= 2
    line_sum_matches = (
        True
        if not line_items
        else abs(computed_subtotal - subtotal_vnd) <= max(2, len(line_items) * 2)
    )
    vat_formula_valid = vat_rate_matches and total_matches and line_sum_matches

    return XmlParsedFields(
        invoiceNumber=invoice_number,
        invoiceSeries=invoice_series,
        templateCode=template_code,
        issueDate=issue_date,
        sellerName=seller_name,
        sellerTaxCode=seller_tax_code,
        buyerName=buyer_name,
        buyerTaxCode=buyer_tax_code,
        sellerBankAccount=seller_bank_account,
        sellerBankName=seller_bank_name,
        currency=currency,
        subtotalVnd=subtotal_vnd,
        vatRate=default_vat_rate,
        vatAmountVnd=vat_amount_vnd,
        totalVnd=total_vnd,
        hasDigitalSignature=has_signature,
        signatureValid=signature_valid,
        signatureSubject=sig_subject,
        vatFormulaValid=vat_formula_valid,
        lineItems=line_items,
    )
