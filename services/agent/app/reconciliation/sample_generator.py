from __future__ import annotations

import io
import os
import unicodedata
from dataclasses import dataclass
from typing import Literal
from xml.sax.saxutils import escape

from PIL import Image, ImageDraw, ImageFilter, ImageFont
from PIL.PngImagePlugin import PngInfo
from pydantic import BaseModel
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


class DemoSampleDescriptor(BaseModel):
    id: str
    titleVi: str
    subtitleVi: str
    category: Literal["clean", "mismatch", "fraud"]
    filename: str
    mimeType: str
    expectedSubtotalVnd: int
    expectedVatVnd: int
    expectedTotalVnd: int
    vendorTaxCode: str
    buyerTaxCode: str


@dataclass(frozen=True)
class GeneratedDemoSample:
    descriptor: DemoSampleDescriptor
    content: bytes


_UNICODE_FONT_PATH_CANDIDATES = [
    r"C:\Windows\Fonts\arial.ttf",
    r"C:\Windows\Fonts\tahoma.ttf",
    r"C:\Windows\Fonts\segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
]

_REGISTERED_FONT_NAME: str | None = None
_CACHE: dict[str, GeneratedDemoSample] | None = None


def _find_ttf_font_path() -> str | None:
    for path in _UNICODE_FONT_PATH_CANDIDATES:
        if os.path.isfile(path):
            return path
    return None


def _get_pdf_font() -> tuple[str, bool]:
    global _REGISTERED_FONT_NAME
    if _REGISTERED_FONT_NAME:
        return _REGISTERED_FONT_NAME, True
    ttf_path = _find_ttf_font_path()
    if ttf_path:
        try:
            pdfmetrics.registerFont(TTFont("VeruneSans", ttf_path))
            _REGISTERED_FONT_NAME = "VeruneSans"
            return _REGISTERED_FONT_NAME, True
        except Exception:
            pass
    return "Helvetica", False


def _ascii_fold(text: str) -> str:
    text = text.replace("đ", "d").replace("Đ", "D")
    nfd = unicodedata.normalize("NFD", text)
    return "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")


def _pdf_text(text: str, supports_unicode: bool) -> str:
    return text if supports_unicode else _ascii_fold(text)


def _build_nd123_xml(
    *,
    invoice_number: str,
    invoice_series: str,
    issue_date: str,
    seller_name: str,
    seller_tax_code: str,
    buyer_name: str,
    buyer_tax_code: str,
    subtotal_vnd: int,
    vat_amount_vnd: int | None = None,
    vat_vnd: int | None = None,
    total_vnd: int,
    seller_bank_account: str = "",
    seller_bank_name: str = "",
    vat_rate: float = 10.0,
    lines: list[dict] | None = None,
    include_signature: bool | None = None,
    signed: bool = True,
) -> bytes:
    vat_final = vat_amount_vnd if vat_amount_vnd is not None else (vat_vnd if vat_vnd is not None else 0)
    has_sig = include_signature if include_signature is not None else signed
    signature_block = (
        f"<DSCKS><NBan><Signature><SignatureValue>VERUNE_DEMO_ND123_SIG_BASE64_PAYLOAD_VALID</SignatureValue>"
        f"<KeyInfo><X509Data><X509SubjectName>CN={escape(seller_name)}, MST={escape(seller_tax_code)}</X509SubjectName>"
        f"<X509Certificate>MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAVeruneDemoCert</X509Certificate></X509Data></KeyInfo>"
        f"</Signature></NBan></DSCKS>"
        if has_sig
        else ""
    )
    bank_block = ""
    if seller_bank_account:
        bank_block += f"<STKNHang>{escape(seller_bank_account)}</STKNHang>"
    if seller_bank_name:
        bank_block += f"<TNHang>{escape(seller_bank_name)}</TNHang>"

    items = lines or [
        {
            "lineNo": 1,
            "sku": "VT-001",
            "description": "Thiết bị văn phòng & vật tư tiêu hao doanh nghiệp",
            "unit": "gói",
            "quantity": 1,
            "unitPriceVnd": subtotal_vnd,
            "vatRate": int(vat_rate),
            "lineTotalVnd": subtotal_vnd,
            "vatAmountVnd": vat_final,
        }
    ]
    lines_xml = []
    for item in items:
        sku_xml = f"<MHHDVu>{escape(str(item.get('sku', '')))}</MHHDVu>" if item.get("sku") else ""
        lines_xml.append(
            f"""        <HHDVu>
          <STT>{item['lineNo']}</STT>
          {sku_xml}
          <THHDVu>{escape(str(item['description']))}</THHDVu>
          <DVTinh>{escape(str(item.get('unit', 'cái')))}</DVTinh>
          <SLuong>{item['quantity']}</SLuong>
          <DGia>{item['unitPriceVnd']}</DGia>
          <ThTien>{item['lineTotalVnd']}</ThTien>
          <TSuat>{item.get('vatRate', vat_rate)}%</TSuat>
        </HHDVu>"""
        )

    xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<HDon>
  <DLHDon>
    <TTChung>
      <THDon>Hóa đơn giá trị gia tăng</THDon>
      <KHMSHDon>1</KHMSHDon>
      <KHHDon>{escape(invoice_series)}</KHHDon>
      <SHDon>{escape(invoice_number)}</SHDon>
      <NLap>{escape(issue_date)}</NLap>
      <DVTTe>VND</DVTTe>
    </TTChung>
    <NDHDon>
      <NBan>
        <Ten>{escape(seller_name)}</Ten>
        <MST>{escape(seller_tax_code)}</MST>
        {bank_block}
      </NBan>
      <NMua>
        <Ten>{escape(buyer_name)}</Ten>
        <MST>{escape(buyer_tax_code)}</MST>
      </NMua>
      <DSHHDVu>
{chr(10).join(lines_xml)}
      </DSHHDVu>
      <TToan>
        <TgTCThue>{subtotal_vnd}</TgTCThue>
        <TgTThue>{vat_final}</TgTThue>
        <TgTTTBSo>{total_vnd}</TgTTTBSo>
      </TToan>
    </NDHDon>
  </DLHDon>
  {signature_block}
</HDon>
"""
    return xml.encode("utf-8")


def _build_vector_pdf(
    *,
    invoice_number: str,
    invoice_series: str,
    issue_date: str,
    seller_name: str,
    seller_tax_code: str,
    buyer_name: str,
    buyer_tax_code: str,
    subtotal_vnd: int,
    vat_vnd: int,
    total_vnd: int,
) -> bytes:
    buf = io.BytesIO()
    font_name, unicode_ok = _get_pdf_font()
    c = canvas.Canvas(buf, pagesize=A4)
    _, h = A4
    y = h - 64

    lines = [
        ("HÓA ĐƠN GIÁ TRỊ GIA TĂNG (VAT INVOICE)", 14),
        (f"Số hóa đơn: {invoice_number}   Ký hiệu: {invoice_series}", 11),
        (f"Ngày lập: {issue_date}", 11),
        (f"Đơn vị bán hàng: {seller_name}", 11),
        (f"MST: {seller_tax_code}", 11),
        (f"Đơn vị mua hàng: {buyer_name}", 11),
        (f"MST bên mua: {buyer_tax_code}", 11),
        ("------------------------------------------------------------", 10),
        (f"Cộng tiền hàng: {subtotal_vnd:,} VND", 11),
        (f"Tiền thuế GTGT (10%): {vat_vnd:,} VND", 11),
        (f"Tổng cộng tiền thanh toán: {total_vnd:,} VND", 12),
    ]
    for text, size in lines:
        c.setFont(font_name, size)
        c.drawString(54, y, _pdf_text(text, unicode_ok))
        y -= 24
    c.showPage()
    c.save()
    return buf.getvalue()


def _build_scanned_png(
    *,
    invoice_number: str,
    invoice_series: str,
    issue_date: str,
    seller_name: str,
    seller_tax_code: str,
    buyer_tax_code: str,
    subtotal_vnd: int,
    vat_vnd: int,
    total_vnd: int,
) -> bytes:
    img = Image.new("RGB", (1100, 720), color=(248, 248, 246))
    draw = ImageDraw.Draw(img)
    ttf = _find_ttf_font_path()
    try:
        font_lg = ImageFont.truetype(ttf, 28) if ttf else ImageFont.load_default()
        font_md = ImageFont.truetype(ttf, 22) if ttf else ImageFont.load_default()
    except Exception:
        font_lg = ImageFont.load_default()
        font_md = ImageFont.load_default()

    text_lines = [
        "HÓA ĐƠN GIÁ TRỊ GIA TĂNG (BẢN SCAN)",
        f"Số hóa đơn: {invoice_number}",
        f"Ký hiệu: {invoice_series}",
        f"Ngày lập: {issue_date}",
        f"Đơn vị bán hàng: {seller_name}",
        f"MST: {seller_tax_code}",
        f"MST bên mua: {buyer_tax_code}",
        f"Cộng tiền hàng: {subtotal_vnd:,}",
        f"Tiền thuế GTGT: {vat_vnd:,}",
        f"Tổng cộng tiền thanh toán: {total_vnd:,}",
    ]
    draw.text((48, 42), text_lines[0], fill=(20, 20, 20), font=font_lg)
    y = 104
    for line in text_lines[1:]:
        draw.text((48, y), line, fill=(32, 32, 32), font=font_md)
        y += 52

    img = img.filter(ImageFilter.GaussianBlur(radius=0.6))
    meta = PngInfo()
    meta.add_text("verune_ocr_hint", "\n".join(text_lines))
    buf = io.BytesIO()
    img.save(buf, format="PNG", pnginfo=meta)
    return buf.getvalue()


def get_demo_samples() -> dict[str, GeneratedDemoSample]:
    global _CACHE
    if _CACHE is not None:
        return _CACHE

    s1 = GeneratedDemoSample(
        descriptor=DemoSampleDescriptor(
            id="SAMPLE_CLEAN_XML",
            titleVi="Hóa đơn điện tử NĐ123 chuẩn (Khớp 8 trường)",
            subtitleVi="XML có chữ ký số hợp lệ, MST mod-11 đúng, khớp 100% số tiền dự kiến.",
            category="clean",
            filename="INV-2026-0101-clean.xml",
            mimeType="application/xml",
            expectedSubtotalVnd=20_000_000,
            expectedVatVnd=2_000_000,
            expectedTotalVnd=22_000_000,
            vendorTaxCode="0312456782",
            buyerTaxCode="0101234567",
        ),
        content=_build_nd123_xml(
            invoice_number="00000101",
            invoice_series="1C26TVR",
            issue_date="2026-12-20",
            seller_name="Công ty TNHH Thiết Bị Văn Phòng Minh An",
            seller_tax_code="0312456782",
            buyer_name="Verune Enterprise",
            buyer_tax_code="0101234567",
            subtotal_vnd=20_000_000,
            vat_vnd=2_000_000,
            total_vnd=22_000_000,
            signed=True,
        ),
    )

    s2 = GeneratedDemoSample(
        descriptor=DemoSampleDescriptor(
            id="SAMPLE_AMOUNT_MISMATCH_PDF",
            titleVi="Hóa đơn PDF lệch tổng tiền vượt dung sai",
            subtitleVi="PDF vector trích xuất tự động, phát hiện tổng thanh toán cao hơn 1.650.000đ.",
            category="mismatch",
            filename="INV-2026-0102-mismatch.pdf",
            mimeType="application/pdf",
            expectedSubtotalVnd=15_000_000,
            expectedVatVnd=1_500_000,
            expectedTotalVnd=16_500_000,
            vendorTaxCode="0312456782",
            buyerTaxCode="0101234567",
        ),
        content=_build_vector_pdf(
            invoice_number="00000102",
            invoice_series="1C26TVR",
            issue_date="2026-12-21",
            seller_name="Công ty TNHH Thiết Bị Văn Phòng Minh An",
            seller_tax_code="0312456782",
            buyer_name="Verune Enterprise",
            buyer_tax_code="0101234567",
            subtotal_vnd=16_500_000,
            vat_vnd=1_650_000,
            total_vnd=18_150_000,
        ),
    )

    s3 = GeneratedDemoSample(
        descriptor=DemoSampleDescriptor(
            id="SAMPLE_MISSING_SIG_XML",
            titleVi="Hóa đơn XML thiếu chữ ký số & sai công thức VAT",
            subtitleVi="Fraud Shield phát hiện thiếu thẻ DSCKS/Signature và cộng sai tổng tiền.",
            category="fraud",
            filename="INV-2026-0103-unsigned.xml",
            mimeType="application/xml",
            expectedSubtotalVnd=12_000_000,
            expectedVatVnd=1_200_000,
            expectedTotalVnd=13_200_000,
            vendorTaxCode="0312456782",
            buyerTaxCode="0101234567",
        ),
        content=_build_nd123_xml(
            invoice_number="00000103",
            invoice_series="1C26TVR",
            issue_date="2026-12-22",
            seller_name="Công ty TNHH Thiết Bị Văn Phòng Minh An",
            seller_tax_code="0312456782",
            buyer_name="Verune Enterprise",
            buyer_tax_code="0101234567",
            subtotal_vnd=12_000_000,
            vat_vnd=1_200_000,
            total_vnd=13_900_000,
            signed=False,
        ),
    )

    s4 = GeneratedDemoSample(
        descriptor=DemoSampleDescriptor(
            id="SAMPLE_RISKY_MST_SCAN",
            titleVi="Ảnh scan hóa đơn: MST sai mod-11 & thuộc Watchlist",
            subtitleVi="Chạy OCR Tesseract trên ảnh scan và kích hoạt cảnh báo Fraud Shield.",
            category="fraud",
            filename="INV-2026-0104-risky-mst.png",
            mimeType="image/png",
            expectedSubtotalVnd=8_000_000,
            expectedVatVnd=800_000,
            expectedTotalVnd=8_800_000,
            vendorTaxCode="0312456782",
            buyerTaxCode="0101234567",
        ),
        content=_build_scanned_png(
            invoice_number="00000104",
            invoice_series="1C26TVR",
            issue_date="2026-12-23",
            seller_name="Doanh nghiệp Rủi Ro Mẫu",
            seller_tax_code="0312345679",
            buyer_tax_code="0101234567",
            subtotal_vnd=8_000_000,
            vat_vnd=800_000,
            total_vnd=8_800_000,
        ),
    )

    _CACHE = {
        s1.descriptor.id: s1,
        s2.descriptor.id: s2,
        s3.descriptor.id: s3,
        s4.descriptor.id: s4,
    }
    return _CACHE
