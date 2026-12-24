from __future__ import annotations

import base64
import io
import shutil
from unittest.mock import patch

import pytest
from PIL import Image
from pytesseract import TesseractNotFoundError

from app.reconciliation.document_extractor import extract_document
from app.reconciliation.llm_client import ReconciliationLlmClient
from app.reconciliation.models import ExtractDocumentRequest
from app.reconciliation.sample_generator import get_demo_samples


def test_extract_xml_and_vector_pdf():
    samples = get_demo_samples()

    xml_sample = samples["SAMPLE_CLEAN_XML"]
    xml_res = extract_document(
        ExtractDocumentRequest(
            filename=xml_sample.descriptor.filename,
            mimeType=xml_sample.descriptor.mimeType,
            docType="invoice_xml",
            contentBase64=base64.b64encode(xml_sample.content).decode("ascii"),
        )
    )
    assert xml_res.extractionProvider == "xml_nd123_parser"
    assert xml_res.overallConfidence == 1.0
    assert xml_res.xmlParsedFields is not None
    assert xml_res.xmlParsedFields.totalVnd == 22_000_000
    assert xml_res.xmlParsedFields.sellerTaxCode == "0312456782"

    pdf_sample = samples["SAMPLE_AMOUNT_MISMATCH_PDF"]
    pdf_res = extract_document(
        ExtractDocumentRequest(
            filename=pdf_sample.descriptor.filename,
            mimeType=pdf_sample.descriptor.mimeType,
            docType="invoice_pdf",
            contentBase64=base64.b64encode(pdf_sample.content).decode("ascii"),
        )
    )
    assert "pdfplumber_vector" in pdf_res.extractionProvider
    assert pdf_res.overallConfidence == 0.95
    assert len(pdf_res.boundingBoxes) > 5
    for box in pdf_res.boundingBoxes:
        x, y, w, h = box.bbox
        assert 0.0 <= x <= 1.0
        assert 0.0 <= y <= 1.0
        assert 0.0 < w <= 1.0
        assert 0.0 < h <= 1.0
    assert pdf_res.ocrFields.get("invoiceNumber") == "00000102"
    assert pdf_res.ocrFields.get("sellerTaxCode") == "0312456782"
    assert pdf_res.ocrFields.get("totalVnd") == 18_150_000


def test_extract_mocked_pytesseract_bbox_and_low_confidence():
    img = Image.new("RGB", (1000, 800), color=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    mock_dict = {
        "text": ["", "MST:", "0100109106", "Tổng", "29,700,000"],
        "conf": ["-1", "95", "92", "88", "68"],
        "left": [0, 50, 140, 50, 400],
        "top": [0, 100, 100, 600, 600],
        "width": [0, 70, 180, 90, 220],
        "height": [0, 30, 30, 35, 35],
    }

    with (
        patch("app.reconciliation.document_extractor.resolve_tesseract_cmd", return_value="/usr/bin/tesseract"),
        patch("app.reconciliation.document_extractor.get_tesseract_status", return_value=(True, ["eng", "vie"])),
        patch("app.reconciliation.document_extractor.pytesseract.image_to_data", return_value=mock_dict),
    ):
        res = extract_document(
            ExtractDocumentRequest(
                filename="scan.png",
                mimeType="image/png",
                docType="invoice_image",
                contentBase64=b64,
            )
        )

    assert res.extractionProvider == "tesseract_ocr"
    assert len(res.boundingBoxes) == 4
    low_boxes = [b for b in res.boundingBoxes if b.needsReview]
    assert len(low_boxes) == 1
    assert low_boxes[0].text == "29,700,000"
    assert low_boxes[0].confidence == pytest.approx(0.68, abs=0.001)
    assert res.ocrFields.get("sellerTaxCode") == "0100109106"


def test_extract_graceful_fallback_when_tesseract_not_found():
    scan_sample = get_demo_samples()["SAMPLE_RISKY_MST_SCAN"]

    with (
        patch("app.reconciliation.document_extractor.resolve_tesseract_cmd", return_value=None),
        patch(
            "app.reconciliation.document_extractor.pytesseract.image_to_data",
            side_effect=TesseractNotFoundError(),
        ),
    ):
        res = extract_document(
            ExtractDocumentRequest(
                filename=scan_sample.descriptor.filename,
                mimeType=scan_sample.descriptor.mimeType,
                docType="invoice_image",
                contentBase64=base64.b64encode(scan_sample.content).decode("ascii"),
            )
        )

    assert any("TESSERACT_UNAVAILABLE" in w for w in res.warnings)
    assert res.ocrFields.get("invoiceNumber") == "00000104"
    assert res.ocrFields.get("totalVnd") == 8_800_000


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="Real tesseract binary not installed on host")
def test_real_pytesseract_ocr_on_scanned_demo_invoice():
    scan_sample = get_demo_samples()["SAMPLE_RISKY_MST_SCAN"]
    res = extract_document(
        ExtractDocumentRequest(
            filename=scan_sample.descriptor.filename,
            mimeType=scan_sample.descriptor.mimeType,
            docType="invoice_image",
            contentBase64=base64.b64encode(scan_sample.content).decode("ascii"),
        )
    )
    assert res.extractionProvider.startswith("tesseract_ocr")
    assert len(res.boundingBoxes) > 5


def test_llm_client_deterministic_and_failover(monkeypatch):
    monkeypatch.setenv("AGENT_LLM_MODE", "deterministic")
    monkeypatch.setenv("BEEKNOEE_API_KEY", "dummy-key")
    client = ReconciliationLlmClient()
    assert client.mode() == "deterministic"
    assert client.is_live_configured() is False
    text, prov = client.chat_completion(system_prompt="s", user_prompt="u")
    assert text is None
    assert prov == "deterministic"


def test_coordinate_provenance_and_ambiguous_values():
    from app.reconciliation.document_extractor import _assign_field_keys_to_boxes, _synthesize_fallback_boxes
    from app.reconciliation.models import OcrBoundingBox
    synthetic = _synthesize_fallback_boxes({"totalVnd": 100})
    assert synthetic and all(b.source == "synthetic" for b in synthetic)

    def box(id: str):
        return OcrBoundingBox(
            id=id,
            fieldKey="token",
            page=1,
            text="100",
            bbox=(0.1, 0.2, 0.3, 0.1),
            confidence=0.99,
            source="measured",
            coordinateSpace="normalized-top-left",
            rotation=0,
        )

    unique = _assign_field_keys_to_boxes([box("a")], {"totalVnd": 100})
    assert unique[0].mapping == "unique"
    repeated = _assign_field_keys_to_boxes([box("a"), box("b")], {"totalVnd": 100})
    assert all(b.mapping == "ambiguous" for b in repeated)
    same_value = _assign_field_keys_to_boxes([box("a")], {"totalVnd": 100, "subtotalVnd": 100})
    assert same_value[0].mapping == "ambiguous"
