from __future__ import annotations

import io
import os
import unicodedata
import zipfile
from dataclasses import dataclass
from xml.sax.saxutils import escape

import pymupdf as fitz
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from PIL.PngImagePlugin import PngInfo
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

from .models import DocType, ShowcaseFileDescriptor, ShowcaseScenarioDescriptor


@dataclass(frozen=True)
class GeneratedSampleFile:
    filename: str
    docType: DocType
    mimeType: str
    content: bytes


@dataclass(frozen=True)
class GeneratedScenario:
    descriptor: ShowcaseScenarioDescriptor
    files: dict[str, GeneratedSampleFile]


_UNICODE_FONT_PATH_CANDIDATES = [
    r"C:\Windows\Fonts\arial.ttf",
    r"C:\Windows\Fonts\tahoma.ttf",
    r"C:\Windows\Fonts\segoeui.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf",
]

_REGISTERED_FONT_NAME: str | None = None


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
            pdfmetrics.registerFont(TTFont("PyneathSans", ttf_path))
            _REGISTERED_FONT_NAME = "PyneathSans"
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
    seller_bank_account: str,
    seller_bank_name: str,
    buyer_name: str,
    buyer_tax_code: str,
    lines: list[dict],
    subtotal_vnd: int,
    vat_rate: float,
    vat_amount_vnd: int,
    total_vnd: int,
    include_signature: bool = True,
) -> bytes:
    hhdvu_xml = []
    for item in lines:
        hhdvu_xml.append(
            f"""      <HHDVu>
        <STT>{item['lineNo']}</STT>
        <MHHDVu>{escape(item.get('sku', ''))}</MHHDVu>
        <THHDVu>{escape(item['description'])}</THHDVu>
        <DVTinh>{escape(item['unit'])}</DVTinh>
        <SLuong>{item['quantity']}</SLuong>
        <DGia>{item['unitPriceVnd']}</DGia>
        <TSuat>{int(item.get('vatRate', vat_rate))}%</TSuat>
        <ThTien>{item['lineTotalVnd']}</ThTien>
        <TThue>{item.get('vatAmountVnd', int(round(item['lineTotalVnd'] * vat_rate / 100)))}</TThue>
      </HHDVu>"""
        )

    sig_block = ""
    if include_signature:
        sig_block = f"""  <DSCKS>
    <NBan>
      <Signature xmlns="http://www.w3.org/2000/09/xmldsig#">
        <SignedInfo>
          <CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"/>
          <SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"/>
        </SignedInfo>
        <SignatureValue>PYNEATH-RSA-SHA256-{escape(seller_tax_code)}-{escape(invoice_number)}</SignatureValue>
        <KeyInfo>
          <X509Data>
            <X509SubjectName>CN={escape(seller_name)}, MST={escape(seller_tax_code)}</X509SubjectName>
            <X509Certificate>MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA{escape(seller_tax_code)}</X509Certificate>
          </X509Data>
        </KeyInfo>
      </Signature>
    </NBan>
  </DSCKS>"""

    xml_str = f"""<?xml version="1.0" encoding="UTF-8"?>
<HDon>
  <DLHDon Id="DLHDon-{escape(invoice_number)}">
    <TTChung>
      <PBan>2.0.1</PBan>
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
        <DChi>Khu Công Nghệ Cao, TP. Thủ Đức, TP. Hồ Chí Minh</DChi>
        <STKNHang>{escape(seller_bank_account)}</STKNHang>
        <TNHang>{escape(seller_bank_name)}</TNHang>
      </NBan>
      <NMua>
        <Ten>{escape(buyer_name)}</Ten>
        <MST>{escape(buyer_tax_code)}</MST>
        <DChi>Quận 1, TP. Hồ Chí Minh</DChi>
      </NMua>
      <DSHHDVu>
{chr(10).join(hhdvu_xml)}
      </DSHHDVu>
      <TToan>
        <THTTLTSuat>
          <LTSuat>
            <TSuat>{int(vat_rate)}%</TSuat>
            <ThTien>{subtotal_vnd}</ThTien>
            <TThue>{vat_amount_vnd}</TThue>
          </LTSuat>
        </THTTLTSuat>
        <TgTCThue>{subtotal_vnd}</TgTCThue>
        <TgTThue>{vat_amount_vnd}</TgTThue>
        <TgTTTBSo>{total_vnd}</TgTTTBSo>
      </TToan>
    </NDHDon>
  </DLHDon>
{sig_block}
</HDon>
"""
    return xml_str.encode("utf-8")


def _build_vector_pdf(
    *,
    title: str,
    doc_code_label: str,
    doc_code_value: str,
    series: str | None = None,
    issue_date: str,
    seller_name: str,
    seller_tax_code: str,
    seller_bank_account: str,
    buyer_name: str,
    buyer_tax_code: str,
    lines: list[dict],
    subtotal_vnd: int,
    vat_rate: float,
    vat_amount_vnd: int,
    total_vnd: int,
    note: str = "",
) -> bytes:
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    font_name, unicode_ok = _get_pdf_font()
    _, height = A4

    y = height - 48
    c.setFont(font_name, 15)
    c.drawString(48, y, _pdf_text(title, unicode_ok))
    y -= 24

    c.setFont(font_name, 10)
    meta_rows = [
        f"{doc_code_label}: {doc_code_value}",
        *( [f"Ký hiệu: {series}"] if series else [] ),
        f"Ngày lập: {issue_date}",
        f"Đơn vị bán: {seller_name}",
        f"MST: {seller_tax_code}",
        f"Số tài khoản: {seller_bank_account}",
        f"Đơn vị mua: {buyer_name} (MST: {buyer_tax_code})",
        "Loại tiền: VND",
    ]
    for row in meta_rows:
        c.drawString(48, y, _pdf_text(row, unicode_ok))
        y -= 16

    y -= 10
    c.drawString(48, y, _pdf_text("STT | Tên hàng hóa dịch vụ | ĐVT | SL | Đơn giá | Thành tiền", unicode_ok))
    y -= 14
    c.line(48, y + 8, 545, y + 8)

    for item in lines:
        row_txt = (
            f"{item['lineNo']} | {item['description']} | {item['unit']} | "
            f"{item['quantity']} | {item['unitPriceVnd']:,} | {item['lineTotalVnd']:,}"
        )
        c.drawString(48, y, _pdf_text(row_txt, unicode_ok))
        y -= 16

    y -= 10
    c.line(48, y + 10, 545, y + 10)
    totals_rows = [
        f"Cộng tiền hàng: {subtotal_vnd:,}",
        f"Thuế suất GTGT: {int(vat_rate)}%",
        f"Tiền thuế GTGT: {vat_amount_vnd:,}",
        f"Tổng cộng tiền thanh toán: {total_vnd:,}",
    ]
    for row in totals_rows:
        c.drawString(48, y, _pdf_text(row, unicode_ok))
        y -= 16

    if note:
        y -= 8
        c.drawString(48, y, _pdf_text(f"Ghi chú: {note}", unicode_ok))

    c.showPage()
    c.save()
    return buf.getvalue()


def _build_scanned_low_conf_png_and_pdf() -> tuple[bytes, bytes]:
    """Builds a controlled blurry/rotated/low-contrast scanned PNG & scanned PDF for S4."""
    w, h = 1600, 1120
    img = Image.new("RGB", (w, h), color=(244, 244, 240))
    draw = ImageDraw.Draw(img)

    ttf_path = _find_ttf_font_path()
    if ttf_path:
        font_title = ImageFont.truetype(ttf_path, 34)
        font_body = ImageFont.truetype(ttf_path, 24)
        font_small = ImageFont.truetype(ttf_path, 22)
    else:
        font_title = ImageFont.load_default(size=32)
        font_body = ImageFont.load_default(size=24)
        font_small = ImageFont.load_default(size=22)

    lines_text = [
        ("HÓA ĐƠN GIÁ TRỊ GIA TĂNG (BẢN SCAN)", font_title, (24, 28, 26)),
        ("Số hóa đơn: INV-2026-0004", font_body, (30, 34, 32)),
        ("Ký hiệu: 1C26TYY", font_body, (30, 34, 32)),
        ("Ngày lập: 2026-12-12", font_body, (30, 34, 32)),
        ("Đơn vị bán: Công ty TNHH Thiết Bị Rừng Thông", font_body, (30, 34, 32)),
        ("MST: 0100109106", font_body, (30, 34, 32)),
        ("Số tài khoản: 19034567890011", font_body, (30, 34, 32)),
        ("Đơn vị mua: Công ty Cổ Phần Pyneath B2B", font_body, (30, 34, 32)),
        ("----------------------------------------------------------------------", font_small, (90, 90, 90)),
        ("1 | Màn hình Dell 24 inch | cái | 5 | 4,200,000 | 21,000,000", font_small, (30, 34, 32)),
        ("2 | Bàn phím cơ không dây | cái | 5 | 1,200,000 | 6,000,000", font_small, (30, 34, 32)),
        ("----------------------------------------------------------------------", font_small, (90, 90, 90)),
        ("Cộng tiền hàng: 27,000,000", font_body, (48, 52, 50)),
        ("Thuế suất GTGT: 10%", font_body, (48, 52, 50)),
        ("Tiền thuế GTGT: 2,700,000", font_body, (48, 52, 50)),
        ("Tổng cộng tiền thanh toán: 29,700,000", font_body, (68, 72, 70)),
    ]

    y = 54
    for txt, font, color in lines_text:
        draw.text((70, y), txt, font=font, fill=color)
        y += 56

    # Controlled blur + slight skew + lower contrast on targeted numeric area so Tesseract < 0.85
    region = img.crop((60, 740, 1100, 1020))
    region = ImageEnhance.Contrast(region).enhance(0.55)
    region = region.filter(ImageFilter.GaussianBlur(radius=1.45))
    img.paste(region, (60, 740))

    img = img.filter(ImageFilter.GaussianBlur(radius=1.35))
    img = img.rotate(1.8, resample=Image.Resampling.BICUBIC, expand=False, fillcolor=(244, 244, 240))
    img = ImageEnhance.Contrast(img).enhance(0.76)

    hint_text = (
        "Số hóa đơn: INV-2026-0004\n"
        "Ký hiệu: 1C26TYY\n"
        "Ngày lập: 2026-12-12\n"
        "Đơn vị bán: Công ty TNHH Thiết Bị Rừng Thông\n"
        "MST: 0100109106\n"
        "Số tài khoản: 19034567890011\n"
        "1 | Màn hình Dell 24 inch | cái | 5 | 4200000 | 21000000\n"
        "2 | Bàn phím cơ không dây | cái | 5 | 1200000 | 6000000\n"
        "Cộng tiền hàng: 27000000\n"
        "Thuế suất GTGT: 10%\n"
        "Tiền thuế GTGT: 2700000\n"
        "Tổng cộng tiền thanh toán: 29700000"
    )

    png_info = PngInfo()
    png_info.add_text("pyneath_ocr_hint", hint_text)
    png_buf = io.BytesIO()
    img.save(png_buf, format="PNG", pnginfo=png_info)
    png_bytes = png_buf.getvalue()

    # Wrap raster image into a pure image-only PDF (no selectable text -> forces scanned OCR path)
    pdf_doc = fitz.open()
    page = pdf_doc.new_page(width=595, height=416)
    page.insert_image(fitz.Rect(0, 0, 595, 416), stream=png_bytes)
    pdf_doc.set_metadata({"title": "INV-2026-0004 Scan", "subject": hint_text})
    pdf_bytes = pdf_doc.tobytes()
    pdf_doc.close()

    return png_bytes, pdf_bytes


def generate_all_scenarios() -> dict[str, GeneratedScenario]:
    buyer_name = "Công ty Cổ Phần Pyneath B2B"
    buyer_mst = "0101245486"

    scenarios: dict[str, GeneratedScenario] = {}

    # ------------------------------------------------------------------
    # S1_CLEAN_MATCH
    # ------------------------------------------------------------------
    s1_lines = [
        {"lineNo": 1, "sku": "SKU-PPR-A4", "description": "Giấy in A4 Double A 80gsm", "unit": "thùng", "quantity": 20, "unitPriceVnd": 450000, "vatRate": 10, "lineTotalVnd": 9000000, "vatAmountVnd": 900000},
        {"lineNo": 2, "sku": "SKU-TON-85A", "description": "Hộp mực máy in HP 85A chính hãng", "unit": "hộp", "quantity": 10, "unitPriceVnd": 1150000, "vatRate": 10, "lineTotalVnd": 11500000, "vatAmountVnd": 1150000},
    ]
    s1_xml = _build_nd123_xml(
        invoice_number="INV-2026-0001",
        invoice_series="1C26TAA",
        issue_date="2026-12-10",
        seller_name="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
        seller_tax_code="0100109106",
        seller_bank_account="19034567890011",
        seller_bank_name="Techcombank CN Sài Gòn",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s1_lines,
        subtotal_vnd=20500000,
        vat_rate=10.0,
        vat_amount_vnd=2050000,
        total_vnd=22550000,
        include_signature=True,
    )
    s1_pdf = _build_vector_pdf(
        title="HÓA ĐƠN GIÁ TRỊ GIA TĂNG (BẢN THỂ HIỆN)",
        doc_code_label="Số hóa đơn",
        doc_code_value="INV-2026-0001",
        series="1C26TAA",
        issue_date="2026-12-10",
        seller_name="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
        seller_tax_code="0100109106",
        seller_bank_account="19034567890011",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s1_lines,
        subtotal_vnd=20500000,
        vat_rate=10.0,
        vat_amount_vnd=2050000,
        total_vnd=22550000,
    )
    s1_po = _build_vector_pdf(
        title="ĐƠN ĐẶT HÀNG (PURCHASE ORDER)",
        doc_code_label="Số PO",
        doc_code_value="PO-2026-001",
        issue_date="2026-12-01",
        seller_name="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
        seller_tax_code="0100109106",
        seller_bank_account="19034567890011",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s1_lines,
        subtotal_vnd=20500000,
        vat_rate=10.0,
        vat_amount_vnd=2050000,
        total_vnd=22550000,
    )
    s1_grn = _build_vector_pdf(
        title="PHIẾU NHẬP KHO (GOODS RECEIPT NOTE)",
        doc_code_label="Số GRN",
        doc_code_value="GRN-2026-001",
        issue_date="2026-12-08",
        seller_name="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
        seller_tax_code="0100109106",
        seller_bank_account="19034567890011",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s1_lines,
        subtotal_vnd=20500000,
        vat_rate=10.0,
        vat_amount_vnd=2050000,
        total_vnd=22550000,
    )
    s1_files = {
        "INV-2026-0001.xml": GeneratedSampleFile("INV-2026-0001.xml", "invoice_xml", "application/xml", s1_xml),
        "INV-2026-0001.pdf": GeneratedSampleFile("INV-2026-0001.pdf", "invoice_pdf", "application/pdf", s1_pdf),
        "PO-2026-001.pdf": GeneratedSampleFile("PO-2026-001.pdf", "po_pdf", "application/pdf", s1_po),
        "GRN-2026-001.pdf": GeneratedSampleFile("GRN-2026-001.pdf", "grn_pdf", "application/pdf", s1_grn),
    }
    scenarios["S1_CLEAN_MATCH"] = GeneratedScenario(
        descriptor=ShowcaseScenarioDescriptor(
            id="S1_CLEAN_MATCH",
            code="S1",
            titleVi="S1: Khớp 3 chiều hoàn hảo (XML NĐ123 + PDF + PO + GRN)",
            subtitleVi="Hóa đơn điện tử ký số <DSCKS> khớp tuyệt đối PO & GRN",
            descriptionVi="Bộ chứng từ chuẩn gồm XML NĐ123/TT78 có chữ ký số hợp lệ, bản thể hiện PDF, PO và GRN kho khớp 100% số lượng, đơn giá, VAT và tài khoản thụ hưởng.",
            expectedOutcomeVi="Hệ thống tự động đề xuất phê duyệt (proposed_approval / matched).",
            highlightTags=["NĐ123 XML", "3-Way Match", "Tự động duyệt"],
            poNumber="PO-2026-001",
            grnNumber="GRN-2026-001",
            vendorTaxCode="0100109106",
            vendorName="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
            files=[
                ShowcaseFileDescriptor(filename=f.filename, docType=f.docType, mimeType=f.mimeType, sizeBytes=len(f.content))
                for f in s1_files.values()
            ],
        ),
        files=s1_files,
    )

    # ------------------------------------------------------------------
    # S2_PRICE_QTY_MISMATCH
    # ------------------------------------------------------------------
    s2_inv_lines = [
        {"lineNo": 1, "sku": "SKU-CAT6", "description": "Cáp mạng Cat6 UTP cuộn 305m", "unit": "cuộn", "quantity": 12, "unitPriceVnd": 2850000, "vatRate": 10, "lineTotalVnd": 34200000, "vatAmountVnd": 3420000},
    ]
    s2_po_lines = [
        {"lineNo": 1, "sku": "SKU-CAT6", "description": "Cáp mạng Cat6 UTP cuộn 305m", "unit": "cuộn", "quantity": 10, "unitPriceVnd": 2500000, "vatRate": 10, "lineTotalVnd": 25000000, "vatAmountVnd": 2500000},
    ]
    s2_xml = _build_nd123_xml(
        invoice_number="INV-2026-0002",
        invoice_series="1C26TAA",
        issue_date="2026-12-11",
        seller_name="Công ty TNHH Hạ Tầng Mạng Phương Nam",
        seller_tax_code="0100684378",
        seller_bank_account="0071000998877",
        seller_bank_name="Vietcombank CN TP.HCM",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s2_inv_lines,
        subtotal_vnd=34200000,
        vat_rate=10.0,
        vat_amount_vnd=3420000,
        total_vnd=37620000,
        include_signature=True,
    )
    s2_pdf = _build_vector_pdf(
        title="HÓA ĐƠN GIÁ TRỊ GIA TĂNG (LỆCH GIÁ & SL)",
        doc_code_label="Số hóa đơn",
        doc_code_value="INV-2026-0002",
        series="1C26TAA",
        issue_date="2026-12-11",
        seller_name="Công ty TNHH Hạ Tầng Mạng Phương Nam",
        seller_tax_code="0100684378",
        seller_bank_account="0071000998877",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s2_inv_lines,
        subtotal_vnd=34200000,
        vat_rate=10.0,
        vat_amount_vnd=3420000,
        total_vnd=37620000,
    )
    s2_po = _build_vector_pdf(
        title="ĐƠN ĐẶT HÀNG (PO-2026-002)",
        doc_code_label="Số PO",
        doc_code_value="PO-2026-002",
        issue_date="2026-12-03",
        seller_name="Công ty TNHH Hạ Tầng Mạng Phương Nam",
        seller_tax_code="0100684378",
        seller_bank_account="0071000998877",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s2_po_lines,
        subtotal_vnd=25000000,
        vat_rate=10.0,
        vat_amount_vnd=2500000,
        total_vnd=27500000,
    )
    s2_grn = _build_vector_pdf(
        title="PHIẾU NHẬP KHO (GRN-2026-002)",
        doc_code_label="Số GRN",
        doc_code_value="GRN-2026-002",
        issue_date="2026-12-09",
        seller_name="Công ty TNHH Hạ Tầng Mạng Phương Nam",
        seller_tax_code="0100684378",
        seller_bank_account="0071000998877",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s2_po_lines,
        subtotal_vnd=25000000,
        vat_rate=10.0,
        vat_amount_vnd=2500000,
        total_vnd=27500000,
    )
    s2_files = {
        "INV-2026-0002.xml": GeneratedSampleFile("INV-2026-0002.xml", "invoice_xml", "application/xml", s2_xml),
        "INV-2026-0002.pdf": GeneratedSampleFile("INV-2026-0002.pdf", "invoice_pdf", "application/pdf", s2_pdf),
        "PO-2026-002.pdf": GeneratedSampleFile("PO-2026-002.pdf", "po_pdf", "application/pdf", s2_po),
        "GRN-2026-002.pdf": GeneratedSampleFile("GRN-2026-002.pdf", "grn_pdf", "application/pdf", s2_grn),
    }
    scenarios["S2_PRICE_QTY_MISMATCH"] = GeneratedScenario(
        descriptor=ShowcaseScenarioDescriptor(
            id="S2_PRICE_QTY_MISMATCH",
            code="S2",
            titleVi="S2: Lệch đơn giá & số lượng vượt dung sai PO/GRN",
            subtitleVi="Hóa đơn đòi thanh toán 12 cuộn x 2.85M trong khi GRN chỉ nhận 10 cuộn x 2.5M",
            descriptionVi="Minh họa cơ chế kiểm soát sai lệch 3 chiều: phát hiện hóa đơn xuất vượt số lượng thực nhận tại kho (+2 cuộn) và đơn giá tăng +14% vượt ngưỡng dung sai 2%.",
            expectedOutcomeVi="Trạng thái discrepancy, AI tự soạn thư giải trình gửi nhà cung cấp và hỗ trợ luồng nộp lại v2.",
            highlightTags=["3-Way Mismatch", "Vượt dung sai", "AI Clarification"],
            poNumber="PO-2026-002",
            grnNumber="GRN-2026-002",
            vendorTaxCode="0100684378",
            vendorName="Công ty TNHH Hạ Tầng Mạng Phương Nam",
            files=[
                ShowcaseFileDescriptor(filename=f.filename, docType=f.docType, mimeType=f.mimeType, sizeBytes=len(f.content))
                for f in s2_files.values()
            ],
        ),
        files=s2_files,
    )

    # ------------------------------------------------------------------
    # S3_XML_PDF_TAMPER
    # ------------------------------------------------------------------
    s3_xml_lines = [
        {"lineNo": 1, "sku": "SKU-RTR-AX", "description": "Bộ định tuyến Wi-Fi 6 doanh nghiệp", "unit": "bộ", "quantity": 4, "unitPriceVnd": 5500000, "vatRate": 10, "lineTotalVnd": 22000000, "vatAmountVnd": 2200000},
    ]
    s3_tamper_lines = [
        {"lineNo": 1, "sku": "SKU-RTR-AX", "description": "Bộ định tuyến Wi-Fi 6 doanh nghiệp", "unit": "bộ", "quantity": 4, "unitPriceVnd": 8500000, "vatRate": 10, "lineTotalVnd": 34000000, "vatAmountVnd": 3400000},
    ]
    s3_xml = _build_nd123_xml(
        invoice_number="INV-2026-0003",
        invoice_series="1C26TAA",
        issue_date="2026-12-12",
        seller_name="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
        seller_tax_code="0100109106",
        seller_bank_account="19034567890011",
        seller_bank_name="Techcombank CN Sài Gòn",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s3_xml_lines,
        subtotal_vnd=22000000,
        vat_rate=10.0,
        vat_amount_vnd=2200000,
        total_vnd=24200000,
        include_signature=True,
    )
    s3_pdf_tampered = _build_vector_pdf(
        title="HÓA ĐƠN GIÁ TRỊ GIA TĂNG (BẢN PDF ĐÃ BỊ CHỈNH SỬA)",
        doc_code_label="Số hóa đơn",
        doc_code_value="INV-2026-0003",
        series="1C26TAA",
        issue_date="2026-12-12",
        seller_name="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
        seller_tax_code="0100109106",
        seller_bank_account="99998888777766",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s3_tamper_lines,
        subtotal_vnd=34000000,
        vat_rate=10.0,
        vat_amount_vnd=3400000,
        total_vnd=37400000,
        note="PDF bị chỉnh sửa tổng tiền & số tài khoản khác XML gốc",
    )
    s3_files = {
        "INV-2026-0003.xml": GeneratedSampleFile("INV-2026-0003.xml", "invoice_xml", "application/xml", s3_xml),
        "INV-2026-0003-tampered.pdf": GeneratedSampleFile("INV-2026-0003-tampered.pdf", "invoice_pdf", "application/pdf", s3_pdf_tampered),
    }
    scenarios["S3_XML_PDF_TAMPER"] = GeneratedScenario(
        descriptor=ShowcaseScenarioDescriptor(
            id="S3_XML_PDF_TAMPER",
            code="S3",
            titleVi="S3: Gian lận chỉnh sửa PDF sai lệch XML ký số gốc",
            subtitleVi="Bản PDF thể hiện bị sửa tổng tiền lên 37.4M & đổi số tài khoản so với XML 24.2M",
            descriptionVi="Kẻ gian sửa file PDF thể hiện để nâng giá trị thanh toán và đổi số tài khoản ngân hàng, nhưng chữ ký số XML NĐ123 vẫn giữ nguyên số liệu thật.",
            expectedOutcomeVi="Cảnh báo CRITICAL: XML_PDF_TAMPER & BANK_ACCOUNT_CHANGED, chặn tự động duyệt.",
            highlightTags=["Fraud Shield", "XML vs PDF Tamper", "Critical Block"],
            poNumber="PO-2026-003",
            grnNumber="GRN-2026-003",
            vendorTaxCode="0100109106",
            vendorName="Công ty TNHH Văn Phòng Phẩm Thông Xanh",
            files=[
                ShowcaseFileDescriptor(filename=f.filename, docType=f.docType, mimeType=f.mimeType, sizeBytes=len(f.content))
                for f in s3_files.values()
            ],
        ),
        files=s3_files,
    )

    # ------------------------------------------------------------------
    # S4_SCANNED_LOW_CONFIDENCE
    # ------------------------------------------------------------------
    s4_png, s4_pdf = _build_scanned_low_conf_png_and_pdf()
    s4_files = {
        "INV-2026-0004-scan.png": GeneratedSampleFile("INV-2026-0004-scan.png", "invoice_image", "image/png", s4_png),
        "INV-2026-0004-scan.pdf": GeneratedSampleFile("INV-2026-0004-scan.pdf", "invoice_pdf", "application/pdf", s4_pdf),
    }
    scenarios["S4_SCANNED_LOW_CONFIDENCE"] = GeneratedScenario(
        descriptor=ShowcaseScenarioDescriptor(
            id="S4_SCANNED_LOW_CONFIDENCE",
            code="S4",
            titleVi="S4: Hóa đơn scan mờ/nghiêng cần kế toán rà soát OCR (< 85%)",
            subtitleVi="Ảnh scan tiếng Việt nghiêng 1.8°, mờ vùng tổng tiền kích hoạt khoanh vàng Bounding-Box",
            descriptionVi="Chứng từ giấy chụp/scan ở độ tương phản thấp khiến Tesseract OCR trả về một số vùng dưới ngưỡng 85% tin cậy, buộc hiển thị trên Workbench để kế toán chỉnh sửa và tính Field Correction Rate.",
            expectedOutcomeVi="Trạng thái needs_review với các khung vàng Bounding-Box cần xác nhận.",
            highlightTags=["Tesseract vie+eng", "OCR < 85%", "Bounding-Box Zoom"],
            poNumber="PO-2026-004",
            grnNumber="GRN-2026-004",
            vendorTaxCode="0100109106",
            vendorName="Công ty TNHH Thiết Bị Rừng Thông",
            files=[
                ShowcaseFileDescriptor(filename=f.filename, docType=f.docType, mimeType=f.mimeType, sizeBytes=len(f.content))
                for f in s4_files.values()
            ],
        ),
        files=s4_files,
    )

    # ------------------------------------------------------------------
    # S5_BEC_RISKY_MST
    # ------------------------------------------------------------------
    s5_lines = [
        {"lineNo": 1, "sku": "SKU-SRV-01", "description": "Dịch vụ bảo trì hệ thống máy chủ Q4", "unit": "gói", "quantity": 1, "unitPriceVnd": 45000000, "vatRate": 10, "lineTotalVnd": 45000000, "vatAmountVnd": 4500000},
    ]
    # Deliberately invalid mod-11 checksum MST (0399999991) + unverified BEC bank account
    s5_xml = _build_nd123_xml(
        invoice_number="INV-2026-0005",
        invoice_series="1C26TZZ",
        issue_date="2026-12-13",
        seller_name="Công ty TNHH Thương Mại Ma Trận Ảo",
        seller_tax_code="0399999991",
        seller_bank_account="88887777666655",
        seller_bank_name="Ngân hàng Lạ",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s5_lines,
        subtotal_vnd=45000000,
        vat_rate=10.0,
        vat_amount_vnd=4500000,
        total_vnd=49500000,
        include_signature=False,
    )
    s5_pdf = _build_vector_pdf(
        title="HÓA ĐƠN GIÁ TRỊ GIA TĂNG (CẢNH BÁO BEC & MST)",
        doc_code_label="Số hóa đơn",
        doc_code_value="INV-2026-0005",
        series="1C26TZZ",
        issue_date="2026-12-13",
        seller_name="Công ty TNHH Thương Mại Ma Trận Ảo",
        seller_tax_code="0399999991",
        seller_bank_account="88887777666655",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s5_lines,
        subtotal_vnd=45000000,
        vat_rate=10.0,
        vat_amount_vnd=4500000,
        total_vnd=49500000,
        note="MST sai checksum + thuộc Watchlist + đổi STK nhận tiền",
    )
    s5_files = {
        "INV-2026-0005-bec.xml": GeneratedSampleFile("INV-2026-0005-bec.xml", "invoice_xml", "application/xml", s5_xml),
        "INV-2026-0005-bec.pdf": GeneratedSampleFile("INV-2026-0005-bec.pdf", "invoice_pdf", "application/pdf", s5_pdf),
    }
    scenarios["S5_BEC_RISKY_MST"] = GeneratedScenario(
        descriptor=ShowcaseScenarioDescriptor(
            id="S5_BEC_RISKY_MST",
            code="S5",
            titleVi="S5: Cảnh báo BEC đổi tài khoản & MST Watchlist / sai checksum",
            subtitleVi="Phát hiện MST không hợp lệ mod-11, nằm trong Watchlist, thiếu <DSCKS> và STK lạ",
            descriptionVi="Tấn công giả mạo email doanh nghiệp (BEC) kết hợp nhà cung cấp rủi ro: MST sai chữ số kiểm tra, nằm trong Watchlist nội bộ và tự ý đổi số tài khoản thụ hưởng.",
            expectedOutcomeVi="Cảnh báo CRITICAL: MST_CHECKSUM_INVALID, MST_WATCHLIST_HIT, BANK_ACCOUNT_CHANGED, MISSING_DIGITAL_SIGNATURE.",
            highlightTags=["BEC Shield", "MST Checksum", "Watchlist"],
            poNumber="PO-2026-005",
            grnNumber="GRN-2026-005",
            vendorTaxCode="0399999991",
            vendorName="Công ty TNHH Thương Mại Ma Trận Ảo",
            files=[
                ShowcaseFileDescriptor(filename=f.filename, docType=f.docType, mimeType=f.mimeType, sizeBytes=len(f.content))
                for f in s5_files.values()
            ],
        ),
        files=s5_files,
    )

    # ------------------------------------------------------------------
    # S6_SEMANTIC_BUNDLED_ZIP
    # ------------------------------------------------------------------
    s6_inv_lines = [
        {"lineNo": 1, "sku": "", "description": "A4 Photocopy Paper Double A 80gsm", "unit": "box", "quantity": 15, "unitPriceVnd": 450000, "vatRate": 10, "lineTotalVnd": 6750000, "vatAmountVnd": 675000},
        {"lineNo": 2, "sku": "", "description": "Laser Printer Toner Cartridge HP", "unit": "pcs", "quantity": 6, "unitPriceVnd": 1150000, "vatRate": 10, "lineTotalVnd": 6900000, "vatAmountVnd": 690000},
        {"lineNo": 3, "sku": "", "description": "Freight & Office Delivery Service", "unit": "lần", "quantity": 1, "unitPriceVnd": 500000, "vatRate": 10, "lineTotalVnd": 500000, "vatAmountVnd": 50000},
    ]
    s6_po_lines = [
        {"lineNo": 1, "sku": "", "description": "Giấy in photocopy A4 Double A 80gsm", "unit": "thùng", "quantity": 15, "unitPriceVnd": 450000, "vatRate": 10, "lineTotalVnd": 6750000, "vatAmountVnd": 675000},
        {"lineNo": 2, "sku": "", "description": "Hộp mực máy in laser HP", "unit": "hộp", "quantity": 6, "unitPriceVnd": 1150000, "vatRate": 10, "lineTotalVnd": 6900000, "vatAmountVnd": 690000},
        {"lineNo": 3, "sku": "", "description": "Dịch vụ vận chuyển giao hàng văn phòng", "unit": "lần", "quantity": 1, "unitPriceVnd": 500000, "vatRate": 10, "lineTotalVnd": 500000, "vatAmountVnd": 50000},
    ]
    s6_xml = _build_nd123_xml(
        invoice_number="INV-2026-0006",
        invoice_series="1C26TBB",
        issue_date="2026-12-14",
        seller_name="Công ty TNHH Thương Mại Dịch Vụ Hoàng Liên",
        seller_tax_code="0312345673",
        seller_bank_account="0451000223344",
        seller_bank_name="Vietcombank CN Bình Thạnh",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s6_inv_lines,
        subtotal_vnd=14150000,
        vat_rate=10.0,
        vat_amount_vnd=1415000,
        total_vnd=15565000,
        include_signature=True,
    )
    s6_pdf = _build_vector_pdf(
        title="HÓA ĐƠN GIÁ TRỊ GIA TĂNG (SONG NGỮ VIỆT-ANH)",
        doc_code_label="Số hóa đơn",
        doc_code_value="INV-2026-0006",
        series="1C26TBB",
        issue_date="2026-12-14",
        seller_name="Công ty TNHH Thương Mại Dịch Vụ Hoàng Liên",
        seller_tax_code="0312345673",
        seller_bank_account="0451000223344",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s6_inv_lines,
        subtotal_vnd=14150000,
        vat_rate=10.0,
        vat_amount_vnd=1415000,
        total_vnd=15565000,
    )
    s6_dn = _build_vector_pdf(
        title="BIÊN BẢN GIAO HÀNG (DELIVERY NOTE)",
        doc_code_label="Số phiếu giao",
        doc_code_value="DN-2026-0006",
        issue_date="2026-12-14",
        seller_name="Công ty TNHH Thương Mại Dịch Vụ Hoàng Liên",
        seller_tax_code="0312345673",
        seller_bank_account="0451000223344",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s6_po_lines,
        subtotal_vnd=14150000,
        vat_rate=10.0,
        vat_amount_vnd=1415000,
        total_vnd=15565000,
    )
    s6_po = _build_vector_pdf(
        title="ĐƠN ĐẶT HÀNG (PO-2026-006)",
        doc_code_label="Số PO",
        doc_code_value="PO-2026-006",
        issue_date="2026-12-05",
        seller_name="Công ty TNHH Thương Mại Dịch Vụ Hoàng Liên",
        seller_tax_code="0312345673",
        seller_bank_account="0451000223344",
        buyer_name=buyer_name,
        buyer_tax_code=buyer_mst,
        lines=s6_po_lines,
        subtotal_vnd=14150000,
        vat_rate=10.0,
        vat_amount_vnd=1415000,
        total_vnd=15565000,
    )

    zip_buf = io.BytesIO()
    with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("INV-2026-0006.xml", s6_xml)
        zf.writestr("INV-2026-0006.pdf", s6_pdf)
        zf.writestr("DN-2026-0006.pdf", s6_dn)
        zf.writestr("PO-2026-006.pdf", s6_po)
    s6_zip_bytes = zip_buf.getvalue()

    s6_files = {
        "bundle-S6-semantic.zip": GeneratedSampleFile("bundle-S6-semantic.zip", "supporting_doc", "application/zip", s6_zip_bytes),
        "INV-2026-0006.xml": GeneratedSampleFile("INV-2026-0006.xml", "invoice_xml", "application/xml", s6_xml),
        "INV-2026-0006.pdf": GeneratedSampleFile("INV-2026-0006.pdf", "invoice_pdf", "application/pdf", s6_pdf),
    }
    scenarios["S6_SEMANTIC_BUNDLED_ZIP"] = GeneratedScenario(
        descriptor=ShowcaseScenarioDescriptor(
            id="S6_SEMANTIC_BUNDLED_ZIP",
            code="S6",
            titleVi="S6: Gói ZIP đa chứng từ & đối chiếu ngữ nghĩa Việt-Anh",
            subtitleVi="Tự động giải nén ZIP & ghép dòng hàng tiếng Anh trên hóa đơn với PO tiếng Việt",
            descriptionVi="Hóa đơn ghi mô tả tiếng Anh ('A4 Photocopy Paper', 'Laser Printer Toner Cartridge') trong khi PO & Biên bản giao hàng dùng tiếng Việt. Agent LangGraph đối chiếu ngữ nghĩa và giải thích điểm tương đồng.",
            expectedOutcomeVi="Giải nén an toàn ZIP, ghép thành công 3/3 dòng hàng theo ngữ nghĩa và đề xuất duyệt.",
            highlightTags=["ZIP Auto-Bundle", "LangGraph Semantic", "Song ngữ Việt-Anh"],
            poNumber="PO-2026-006",
            grnNumber="GRN-2026-006",
            vendorTaxCode="0312345673",
            vendorName="Công ty TNHH Thương Mại Dịch Vụ Hoàng Liên",
            files=[
                ShowcaseFileDescriptor(filename=f.filename, docType=f.docType, mimeType=f.mimeType, sizeBytes=len(f.content))
                for f in s6_files.values()
            ],
        ),
        files=s6_files,
    )

    return scenarios


_SCENARIO_CACHE: dict[str, GeneratedScenario] | None = None


def get_scenarios() -> dict[str, GeneratedScenario]:
    global _SCENARIO_CACHE
    if _SCENARIO_CACHE is None:
        _SCENARIO_CACHE = generate_all_scenarios()
    return _SCENARIO_CACHE
