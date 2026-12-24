from __future__ import annotations

import base64
import io
import os
import re
import shutil
import unicodedata
from typing import Any

import pymupdf as fitz
import pdfplumber
import pytesseract
from PIL import Image, ImageOps
from pytesseract import Output, TesseractNotFoundError

from .llm_client import default_llm_client
from .models import (
    ExtractDocumentRequest,
    ExtractDocumentResponse,
    LineItem,
    OcrBoundingBox,
)
from .xml_parser import _parse_int_vnd, _parse_number, _parse_vat_rate, parse_vn_einvoice_xml

LOW_CONFIDENCE_THRESHOLD = 0.85


def resolve_tesseract_cmd() -> str | None:
    env_cmd = os.getenv("TESSERACT_CMD", "").strip()
    if env_cmd and os.path.isfile(env_cmd):
        pytesseract.pytesseract.tesseract_cmd = env_cmd
        return env_cmd
    which_cmd = shutil.which("tesseract")
    if which_cmd:
        pytesseract.pytesseract.tesseract_cmd = which_cmd
        return which_cmd
    win_default = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
    if os.path.isfile(win_default):
        pytesseract.pytesseract.tesseract_cmd = win_default
        return win_default
    return None


def get_tesseract_status() -> tuple[bool, list[str]]:
    cmd = resolve_tesseract_cmd()
    if not cmd:
        return False, []
    try:
        langs = pytesseract.get_languages(config="")
        return True, sorted(langs)
    except Exception:
        return True, []


def _choose_tesseract_lang() -> str:
    available, langs = get_tesseract_status()
    if not available:
        return "vie+eng"
    if "vie" in langs and "eng" in langs:
        return "vie+eng"
    if "vie" in langs:
        return "vie"
    if "eng" in langs:
        return "eng"
    return "vie+eng"


def _normalize_box(x: float, y: float, w: float, h: float, page_w: float, page_h: float) -> tuple[float, float, float, float]:
    pw = max(1.0, float(page_w))
    ph = max(1.0, float(page_h))
    nx = max(0.0, min(1.0, round(x / pw, 4)))
    ny = max(0.0, min(1.0, round(y / ph, 4)))
    nw = max(0.001, min(1.0 - nx, round(w / pw, 4)))
    nh = max(0.001, min(1.0 - ny, round(h / ph, 4)))
    return (nx, ny, nw, nh)


def parse_invoice_text_fields(raw_text: str) -> tuple[dict[str, Any], list[LineItem]]:
    """Deterministic regex & tabular parser for Vietnamese/English B2B invoices, POs, and GRNs."""
    text = unicodedata.normalize("NFC", raw_text or "")
    fields: dict[str, Any] = {}

    # Invoice number / PO number / GRN number
    m_inv = re.search(
        r"(?:Số\s*hóa\s*đơn|Số\s*HĐ|Invoice\s*No\.?|SHDon)\s*[:#]?\s*([A-Z0-9\-/]{3,24})",
        text,
        re.IGNORECASE,
    )
    if m_inv:
        fields["invoiceNumber"] = m_inv.group(1).strip()

    m_series = re.search(
        r"(?:Ký\s*hiệu|KHHDon|Series)\s*[:#]?\s*([A-Z0-9\-/]{3,16})",
        text,
        re.IGNORECASE,
    )
    if m_series:
        fields["invoiceSeries"] = m_series.group(1).strip()

    m_date = re.search(
        r"(?:Ngày\s*lập|Ngày\s*HĐ|Issue\s*Date|Date)\s*[:#]?\s*(\d{4}-\d{2}-\d{2}|\d{2}/\d{2}/\d{4})",
        text,
        re.IGNORECASE,
    )
    if m_date:
        fields["issueDate"] = m_date.group(1).strip()

    # Tax ID (MST) — extract both Seller MST and Buyer MST
    m_seller_mst = re.search(
        r"(?:Đơn\s*vị\s*bán|Người\s*bán|Bên\s*bán|Seller|NCC).*?(?:MST|Mã\s*số\s*thuế|Tax\s*(?:Code|ID))\s*[:#]?\s*([0-9]{10}(?:-[0-9]{3})?)",
        text,
        re.IGNORECASE | re.DOTALL,
    )
    all_msts = [
        m.group(1).strip()
        for m in re.finditer(
            r"(?:MST|Mã\s*số\s*thuế|Tax\s*(?:Code|ID))\s*[:#]?\s*([0-9]{10}(?:-[0-9]{3})?)",
            text,
            re.IGNORECASE,
        )
    ]
    if m_seller_mst:
        fields["sellerTaxCode"] = m_seller_mst.group(1).strip()
        fields["vendorTaxCode"] = fields["sellerTaxCode"]
    elif all_msts:
        fields["sellerTaxCode"] = all_msts[0]
        fields["vendorTaxCode"] = fields["sellerTaxCode"]

    m_buyer_mst = re.search(
        r"(?:Đơn\s*vị\s*mua|Người\s*mua|Bên\s*mua|Buyer|Khách\s*hàng).*?(?:MST|Mã\s*số\s*thuế|Tax\s*(?:Code|ID))\s*[:#]?\s*([0-9]{10}(?:-[0-9]{3})?)",
        text,
        re.IGNORECASE | re.DOTALL,
    )
    if m_buyer_mst:
        fields["buyerTaxCode"] = m_buyer_mst.group(1).strip()
    elif len(all_msts) >= 2:
        seller_mst = fields.get("sellerTaxCode")
        distinct_buyer = next((mst for mst in all_msts if mst != seller_mst), None)
        if distinct_buyer:
            fields["buyerTaxCode"] = distinct_buyer

    # Seller name
    m_seller_name = re.search(
        r"(?:Đơn\s*vị\s*bán\s*hàng|Người\s*bán|Seller)\s*[:#]?\s*([^\n\r]{3,120})",
        text,
        re.IGNORECASE,
    )
    if m_seller_name:
        fields["sellerName"] = m_seller_name.group(1).strip()

    # Bank account
    m_bank = re.search(
        r"(?:Số\s*tài\s*khoản|STK|Bank\s*Account|Account\s*No\.?)\s*[:#]?\s*([0-9]{6,22})",
        text,
        re.IGNORECASE,
    )
    if m_bank:
        fields["sellerBankAccount"] = m_bank.group(1).strip()

    # Currency
    m_curr = re.search(r"(?:Loại\s*tiền|Currency)\s*[:#]?\s*(VND|USD|EUR)", text, re.IGNORECASE)
    fields["currency"] = m_curr.group(1).upper() if m_curr else "VND"

    # Subtotal, VAT, Total
    m_sub = re.search(
        r"(?:Cộng\s*tiền\s*hàng|Tiền\s*hàng\s*chưa\s*thuế|Subtotal)\s*[:#]?\s*([0-9][0-9.,]*)",
        text,
        re.IGNORECASE,
    )
    if m_sub:
        fields["subtotalVnd"] = _parse_int_vnd(m_sub.group(1), 0)

    m_vat_rate = re.search(
        r"(?:Thuế\s*suất\s*GTGT|VAT\s*Rate)\s*[:#]?\s*(\d{1,2}(?:[.,]\d+)?)\s*%?",
        text,
        re.IGNORECASE,
    )
    if m_vat_rate:
        fields["vatRate"] = _parse_vat_rate(m_vat_rate.group(1), 10.0)

    m_vat_amt = re.search(
        r"(?:Tiền\s*thuế\s*GTGT|Thuế\s*GTGT|VAT\s*Amount)\s*[:#]?\s*([0-9][0-9.,]*)",
        text,
        re.IGNORECASE,
    )
    if m_vat_amt:
        fields["vatAmountVnd"] = _parse_int_vnd(m_vat_amt.group(1), 0)

    m_total = re.search(
        r"(?:Tổng\s*cộng\s*tiền\s*thanh\s*toán|Tổng\s*thanh\s*toán|Grand\s*Total|Total\s*Amount)\s*[:#]?\s*([0-9][0-9.,]*)",
        text,
        re.IGNORECASE,
    )
    if m_total:
        fields["totalVnd"] = _parse_int_vnd(m_total.group(1), 0)

    # Line items pattern: "<idx> | <desc> | <unit> | <qty> | <price> | <total>" or spaced columns
    line_items: list[LineItem] = []
    for line in text.splitlines():
        clean = line.strip()
        if not clean:
            continue
        # Pipe or multi-space separated rows starting with line number
        m_pipe = re.match(
            r"^(\d{1,2})\s*\|\s*(.+?)\s*\|\s*([^\s|]+)\s*\|\s*([0-9.,]+)\s*\|\s*([0-9.,]+)\s*\|\s*([0-9.,]+)$",
            clean,
        )
        if m_pipe:
            idx = int(m_pipe.group(1))
            desc = m_pipe.group(2).strip()
            unit = m_pipe.group(3).strip()
            qty = _parse_number(m_pipe.group(4), 1.0)
            unit_price = _parse_int_vnd(m_pipe.group(5), 0)
            line_total = _parse_int_vnd(m_pipe.group(6), int(round(qty * unit_price)))
            vat_rate = float(fields.get("vatRate", 10.0))
            line_items.append(
                LineItem(
                    lineNo=idx,
                    description=desc,
                    unit=unit,
                    quantity=qty,
                    unitPriceVnd=unit_price,
                    vatRate=vat_rate,
                    vatAmountVnd=int(round(line_total * vat_rate / 100.0)),
                    lineTotalVnd=line_total,
                    confidence=0.95,
                )
            )
            continue

        # Fallback: space-separated row starting with 1..99 and ending with qty unit_price line_total
        m_space = re.match(
            r"^(\d{1,2})\s+([A-Za-zÀ-ỹ0-9\s\-/,().]{4,80}?)\s{2,}([A-Za-zÀ-ỹ]{1,12})\s+([0-9.,]+)\s+([0-9.,]{4,})\s+([0-9.,]{4,})$",
            clean,
        )
        if m_space:
            idx = int(m_space.group(1))
            desc = m_space.group(2).strip()
            unit = m_space.group(3).strip()
            qty = _parse_number(m_space.group(4), 1.0)
            unit_price = _parse_int_vnd(m_space.group(5), 0)
            line_total = _parse_int_vnd(m_space.group(6), int(round(qty * unit_price)))
            vat_rate = float(fields.get("vatRate", 10.0))
            line_items.append(
                LineItem(
                    lineNo=idx,
                    description=desc,
                    unit=unit,
                    quantity=qty,
                    unitPriceVnd=unit_price,
                    vatRate=vat_rate,
                    vatAmountVnd=int(round(line_total * vat_rate / 100.0)),
                    lineTotalVnd=line_total,
                    confidence=0.9,
                )
            )

    if line_items and "subtotalVnd" not in fields:
        fields["subtotalVnd"] = sum(item.lineTotalVnd for item in line_items)

    return fields, line_items


def _assign_field_keys_to_boxes(
    boxes: list[OcrBoundingBox],
    fields: dict[str, Any],
) -> list[OcrBoundingBox]:
    """Tags OCR word bounding boxes matching key invoice fields so UI zoom/highlight targets them."""
    targets: list[tuple[str, str]] = []
    for key in (
        "invoiceNumber",
        "invoiceSeries",
        "issueDate",
        "sellerTaxCode",
        "buyerTaxCode",
        "sellerBankAccount",
        "subtotalVnd",
        "vatAmountVnd",
        "totalVnd",
    ):
        val = fields.get(key)
        if val is not None and str(val).strip():
            targets.append((key, str(val).strip()))
            if isinstance(val, int):
                targets.append((key, f"{val:,}".replace(",", ".")))
                targets.append((key, f"{val:,}"))

    candidates: dict[str, list[OcrBoundingBox]] = {}
    for box in boxes:
        token_clean = box.text.strip().rstrip(":;,")
        keys = {key for key, target in targets if token_clean == target}
        if len(keys) == 1:
            key = next(iter(keys))
            box.fieldKey = key
            candidates.setdefault(key, []).append(box)
        elif keys:
            box.mapping = "ambiguous"
    for matches in candidates.values():
        for box in matches:
            box.mapping = "unique" if len(matches) == 1 else "ambiguous"
    return boxes


def _ocr_image_with_pytesseract(
    image: Image.Image,
    *,
    page: int = 1,
) -> tuple[str, list[OcrBoundingBox], list[str]]:
    """Runs pytesseract.image_to_data on a Pillow image and returns (text, normalized_boxes, warnings)."""
    warnings: list[str] = []
    resolve_tesseract_cmd()
    lang = _choose_tesseract_lang()
    rgb = image.convert("RGB")
    gray = ImageOps.grayscale(rgb)
    width, height = gray.size

    try:
        data = pytesseract.image_to_data(gray, lang=lang, output_type=Output.DICT)
    except TesseractNotFoundError:
        warnings.append(
            "TESSERACT_UNAVAILABLE: Không tìm thấy binary tesseract OCR cục bộ; sử dụng trích xuất dự phòng."
        )
        return "", [], warnings
    except Exception as err:
        warnings.append(f"TESSERACT_OCR_WARNING: {err}")
        return "", [], warnings

    words: list[str] = []
    boxes: list[OcrBoundingBox] = []
    n = len(data.get("text", []))
    for i in range(n):
        word = (data["text"][i] or "").strip()
        if not word:
            continue
        raw_conf = data["conf"][i]
        try:
            conf_float = float(raw_conf)
        except (TypeError, ValueError):
            conf_float = -1.0
        if conf_float < 0:
            continue
        conf = max(0.0, min(1.0, round(conf_float / 100.0, 4)))
        left = float(data["left"][i])
        top = float(data["top"][i])
        bw = float(data["width"][i])
        bh = float(data["height"][i])
        words.append(word)
        boxes.append(
            OcrBoundingBox(
                id=f"p{page}_b{len(boxes) + 1}",
                source="measured", coordinateSpace="normalized-top-left", rotation=0,
                fieldKey="token",
                page=page,
                text=word,
                bbox=_normalize_box(left, top, bw, bh, width, height),
                confidence=conf,
                needsReview=conf < LOW_CONFIDENCE_THRESHOLD,
            )
        )

    return " ".join(words), boxes, warnings


def _llm_normalize_fields(
    *,
    raw_text: str,
    existing_fields: dict[str, Any],
    image_base64: str | None = None,
    image_mime: str = "image/png",
) -> tuple[dict[str, Any], list[LineItem] | None, str | None]:
    if not default_llm_client.is_live_configured():
        return existing_fields, None, None

    system_prompt = (
        "Bạn là bộ chuẩn hóa dữ liệu hóa đơn B2B Việt Nam. "
        "Trích xuất JSON gồm: invoiceNumber, invoiceSeries, issueDate, sellerName, sellerTaxCode, "
        "buyerTaxCode, sellerBankAccount, currency, subtotalVnd (int), vatRate (float), vatAmountVnd (int), totalVnd (int), "
        "và lineItems ([{lineNo, description, unit, quantity, unitPriceVnd, vatRate, lineTotalVnd}])."
    )
    user_prompt = f"Văn bản OCR:\n{raw_text[:3500]}\n\nTrường đã đọc sơ bộ:\n{existing_fields}"
    parsed, provider = default_llm_client.chat_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        image_base64=image_base64,
        image_mime=image_mime,
    )
    if not parsed:
        return existing_fields, None, None

    merged = dict(existing_fields)
    for k in (
        "invoiceNumber",
        "invoiceSeries",
        "issueDate",
        "sellerName",
        "sellerTaxCode",
        "buyerTaxCode",
        "sellerBankAccount",
        "currency",
        "subtotalVnd",
        "vatRate",
        "vatAmountVnd",
        "totalVnd",
    ):
        if parsed.get(k) not in (None, ""):
            merged[k] = parsed[k]
    if merged.get("sellerTaxCode"):
        merged["vendorTaxCode"] = merged["sellerTaxCode"]

    parsed_lines: list[LineItem] | None = None
    raw_lines = parsed.get("lineItems")
    if isinstance(raw_lines, list) and raw_lines:
        items: list[LineItem] = []
        for idx, item in enumerate(raw_lines, start=1):
            if not isinstance(item, dict):
                continue
            try:
                qty = float(item.get("quantity", 1))
                price = int(item.get("unitPriceVnd", 0))
                total = int(item.get("lineTotalVnd", round(qty * price)))
                vr = float(item.get("vatRate", merged.get("vatRate", 10.0)))
                items.append(
                    LineItem(
                        lineNo=int(item.get("lineNo", idx)),
                        description=str(item.get("description", f"Dòng {idx}")),
                        unit=str(item.get("unit", "cái")),
                        quantity=qty,
                        unitPriceVnd=price,
                        vatRate=vr,
                        vatAmountVnd=int(round(total * vr / 100.0)),
                        lineTotalVnd=total,
                        confidence=0.9,
                    )
                )
            except Exception:
                continue
        if items:
            parsed_lines = items

    return merged, parsed_lines, provider


def _synthesize_fallback_boxes(fields: dict[str, Any]) -> list[OcrBoundingBox]:
    boxes: list[OcrBoundingBox] = []
    idx = 1
    for k in ("invoiceNumber", "sellerTaxCode", "sellerBankAccount", "totalVnd"):
        if k in fields and fields[k] not in (None, ""):
            boxes.append(
                OcrBoundingBox(
                    id=f"p1_b{idx}",
                    source="synthetic",
                    fieldKey=k,
                    page=1,
                    text=str(fields[k]),
                    bbox=(0.1, round(0.15 + idx * 0.08, 3), 0.35, 0.045),
                    confidence=0.72,
                    needsReview=True,
                )
            )
            idx += 1
    return boxes


def extract_document(req: ExtractDocumentRequest) -> ExtractDocumentResponse:
    """Hybrid document extractor across XML, Vector PDF, Scanned PDF, and PNG/JPG images."""
    try:
        raw_bytes = base64.b64decode(req.contentBase64, validate=False)
    except Exception as err:
        raise ValueError(f"Invalid base64 payload: {err}") from err

    lower_name = req.filename.lower()
    lower_mime = req.mimeType.lower()

    # 1. XML NĐ123/TT78
    if req.docType == "invoice_xml" or lower_name.endswith(".xml") or "xml" in lower_mime:
        xml_fields = parse_vn_einvoice_xml(raw_bytes)
        ocr_fields: dict[str, Any] = {
            "invoiceNumber": xml_fields.invoiceNumber,
            "invoiceSeries": xml_fields.invoiceSeries,
            "issueDate": xml_fields.issueDate,
            "sellerName": xml_fields.sellerName,
            "sellerTaxCode": xml_fields.sellerTaxCode,
            "vendorTaxCode": xml_fields.sellerTaxCode,
            "buyerName": xml_fields.buyerName,
            "buyerTaxCode": xml_fields.buyerTaxCode,
            "sellerBankAccount": xml_fields.sellerBankAccount,
            "sellerBankName": xml_fields.sellerBankName,
            "currency": xml_fields.currency,
            "subtotalVnd": xml_fields.subtotalVnd,
            "vatRate": xml_fields.vatRate,
            "vatAmountVnd": xml_fields.vatAmountVnd,
            "totalVnd": xml_fields.totalVnd,
        }
        warnings: list[str] = []
        if not xml_fields.hasDigitalSignature:
            warnings.append("XML thiếu chữ ký số <DSCKS>.")
        if not xml_fields.vatFormulaValid:
            warnings.append("Công thức tính thuế GTGT trên XML không khớp trong dung sai ±2 VND.")
        return ExtractDocumentResponse(
            docType=req.docType,
            extractionProvider="xml_nd123_parser",
            rawText=raw_bytes.decode("utf-8", errors="replace"),
            ocrFields=ocr_fields,
            boundingBoxes=[],
            xmlParsedFields=xml_fields,
            lineItems=xml_fields.lineItems,
            overallConfidence=1.0,
            warnings=warnings,
        )

    # 2. PDF (Vector vs Scanned)
    if lower_name.endswith(".pdf") or "pdf" in lower_mime or req.docType in ("invoice_pdf", "po_pdf", "grn_pdf"):
        warnings: list[str] = []
        vector_text_parts: list[str] = []
        vector_boxes: list[OcrBoundingBox] = []
        table_lines: list[LineItem] = []

        with pdfplumber.open(io.BytesIO(raw_bytes)) as pdf:
            for page_idx, page in enumerate(pdf.pages, start=1):
                txt = page.extract_text() or ""
                if txt.strip():
                    vector_text_parts.append(txt)
                pw = float(page.width or 595.0)
                ph = float(page.height or 842.0)
                for word_obj in page.extract_words() or []:
                    wtxt = str(word_obj.get("text", "")).strip()
                    if not wtxt:
                        continue
                    x0 = float(word_obj.get("x0", 0.0))
                    top = float(word_obj.get("top", 0.0))
                    x1 = float(word_obj.get("x1", x0 + 10.0))
                    bottom = float(word_obj.get("bottom", top + 10.0))
                    vector_boxes.append(
                        OcrBoundingBox(
                            id=f"p{page_idx}_b{len(vector_boxes) + 1}",
                            source="measured", coordinateSpace="normalized-top-left", rotation=int(page.rotation or 0),
                            fieldKey="token",
                            page=page_idx,
                            text=wtxt,
                            bbox=_normalize_box(x0, top, max(1.0, x1 - x0), max(1.0, bottom - top), pw, ph),
                            confidence=0.95,
                            needsReview=False,
                        )
                    )
                for table in page.extract_tables() or []:
                    for row in table:
                        if not row or len(row) < 5:
                            continue
                        first_cell = str(row[0] or "").strip()
                        if not first_cell.isdigit():
                            continue
                        desc = str(row[1] or "").strip()
                        unit = str(row[2] or "cái").strip()
                        qty = _parse_number(str(row[3] or "1"), 1.0)
                        unit_price = _parse_int_vnd(str(row[4] or "0"), 0)
                        line_total = _parse_int_vnd(
                            str(row[5] or "") if len(row) > 5 else "",
                            int(round(qty * unit_price)),
                        )
                        table_lines.append(
                            LineItem(
                                lineNo=int(first_cell),
                                description=desc or f"Mục {first_cell}",
                                unit=unit or "cái",
                                quantity=qty,
                                unitPriceVnd=unit_price,
                                vatRate=10.0,
                                vatAmountVnd=int(round(line_total * 0.10)),
                                lineTotalVnd=line_total,
                                confidence=0.95,
                            )
                        )

        joined_vector = "\n".join(vector_text_parts).strip()
        if len(joined_vector) >= 20:
            fields, regex_lines = parse_invoice_text_fields(joined_vector)
            line_items = table_lines if table_lines else regex_lines
            if line_items and "subtotalVnd" not in fields:
                fields["subtotalVnd"] = sum(item.lineTotalVnd for item in line_items)
            fields, llm_lines, llm_provider = _llm_normalize_fields(
                raw_text=joined_vector,
                existing_fields=fields,
            )
            if llm_lines and not line_items:
                line_items = llm_lines
            _assign_field_keys_to_boxes(vector_boxes, fields)
            provider = f"pdfplumber_vector+{llm_provider}" if llm_provider else "pdfplumber_vector"
            return ExtractDocumentResponse(
                docType=req.docType,
                extractionProvider=provider,
                rawText=joined_vector,
                ocrFields=fields,
                boundingBoxes=vector_boxes,
                xmlParsedFields=None,
                lineItems=line_items,
                overallConfidence=0.95,
                warnings=warnings,
            )

        # Scanned PDF -> render pages at 200 DPI via PyMuPDF and run pytesseract
        ocr_texts: list[str] = []
        ocr_boxes: list[OcrBoundingBox] = []
        first_page_b64: str | None = None
        meta_text = ""
        with fitz.open(stream=raw_bytes, filetype="pdf") as doc:
            meta_text = (doc.metadata or {}).get("subject", "") or (doc.metadata or {}).get("keywords", "")
            for page_idx, page in enumerate(doc, start=1):
                pix = page.get_pixmap(dpi=200)
                img_bytes = pix.tobytes("png")
                if page_idx == 1:
                    first_page_b64 = base64.b64encode(img_bytes).decode("ascii")
                with Image.open(io.BytesIO(img_bytes)) as img:
                    ptxt, pboxes, pwarn = _ocr_image_with_pytesseract(img, page=page_idx)
                if ptxt:
                    ocr_texts.append(ptxt)
                ocr_boxes.extend(pboxes)
                warnings.extend(pwarn)

        raw_text = unicodedata.normalize("NFC", "\n".join(ocr_texts).strip())
        if not raw_text and meta_text.strip():
            raw_text = unicodedata.normalize("NFC", meta_text.strip())
        fields, line_items = parse_invoice_text_fields(raw_text)
        fields, llm_lines, llm_provider = _llm_normalize_fields(
            raw_text=raw_text,
            existing_fields=fields,
            image_base64=first_page_b64,
            image_mime="image/png",
        )
        if llm_lines and not line_items:
            line_items = llm_lines
        if not ocr_boxes and fields:
            ocr_boxes = _synthesize_fallback_boxes(fields)
        _assign_field_keys_to_boxes(ocr_boxes, fields)
        avg_conf = (
            round(sum(b.confidence for b in ocr_boxes) / len(ocr_boxes), 4)
            if ocr_boxes
            else 0.72
        )
        provider = (
            f"pymupdf_tesseract_ocr+{llm_provider}"
            if llm_provider
            else ("pymupdf_tesseract_ocr" if not any("TESSERACT_UNAVAILABLE" in w for w in warnings) and ocr_boxes else "pymupdf_fallback")
        )
        return ExtractDocumentResponse(
            docType=req.docType,
            extractionProvider=provider,
            rawText=raw_text,
            ocrFields=fields,
            boundingBoxes=ocr_boxes,
            xmlParsedFields=None,
            lineItems=line_items,
            overallConfidence=avg_conf,
            warnings=list(dict.fromkeys(warnings)),
        )

    # 3. Raster Image (PNG / JPG)
    with Image.open(io.BytesIO(raw_bytes)) as img:
        raw_text, ocr_boxes, warnings = _ocr_image_with_pytesseract(img, page=1)
        if not raw_text and isinstance(img.info, dict):
            # PNG tEXt fallback metadata when tesseract binary is absent in local Windows dev
            fallback_hint = img.info.get("verune_ocr_hint", "")
            if fallback_hint:
                raw_text = str(fallback_hint)

    raw_text = unicodedata.normalize("NFC", raw_text)
    fields, line_items = parse_invoice_text_fields(raw_text)
    fields, llm_lines, llm_provider = _llm_normalize_fields(
        raw_text=raw_text,
        existing_fields=fields,
        image_base64=req.contentBase64,
        image_mime=req.mimeType if req.mimeType.startswith("image/") else "image/png",
    )
    if llm_lines and not line_items:
        line_items = llm_lines

    if not ocr_boxes and fields:
        ocr_boxes = _synthesize_fallback_boxes(fields)

    _assign_field_keys_to_boxes(ocr_boxes, fields)
    avg_conf = (
        round(sum(b.confidence for b in ocr_boxes) / len(ocr_boxes), 4)
        if ocr_boxes
        else 0.72
    )
    provider = (
        f"tesseract_ocr+{llm_provider}"
        if llm_provider
        else ("tesseract_ocr" if not any("TESSERACT_UNAVAILABLE" in w for w in warnings) else "image_fallback")
    )
    return ExtractDocumentResponse(
        docType=req.docType,
        extractionProvider=provider,
        rawText=raw_text,
        ocrFields=fields,
        boundingBoxes=ocr_boxes,
        xmlParsedFields=None,
        lineItems=line_items,
        overallConfidence=avg_conf,
        warnings=list(dict.fromkeys(warnings)),
    )
