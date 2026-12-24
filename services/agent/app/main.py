from __future__ import annotations

from fastapi import Depends, FastAPI, HTTPException, Response, status

from .reconciliation.document_extractor import extract_document, get_tesseract_status
from .reconciliation.expense_matcher import (
    ExpenseMatchRequest,
    ExpenseMatchResponse,
    match_expense_invoice,
)
from .reconciliation.llm_client import default_llm_client
from .reconciliation.models import (
    ExtractDocumentRequest,
    ExtractDocumentResponse,
)
from .reconciliation.sample_generator import DemoSampleDescriptor, get_demo_samples
from .security import verify_internal_secret

app = FastAPI(
    title="Verune Enterprise Invoice OCR & Fraud Shield Agent",
    version="2.0.0",
)


@app.get("/health")
def health() -> dict:
    tesseract_ok, langs = get_tesseract_status()
    return {
        "status": "ok",
        "service": "verune-invoice-agent",
        "contractVersion": "2.0.0",
        "tesseractAvailable": tesseract_ok,
        "tesseractLanguages": langs,
        "llmMode": default_llm_client.mode(),
        "llmLiveConfigured": default_llm_client.is_live_configured(),
    }


@app.post(
    "/internal/v1/reconciliation/extract",
    response_model=ExtractDocumentResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_extract_document(req: ExtractDocumentRequest) -> ExtractDocumentResponse:
    try:
        return extract_document(req)
    except ValueError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "DOCUMENT_EXTRACTION_ERROR", "message": str(err)},
        ) from err
    except Exception as err:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={
                "code": "DOCUMENT_EXTRACTION_ERROR",
                "message": f"Failed to parse document '{req.filename}': {err}",
            },
        ) from err


@app.post(
    "/internal/v1/expenses/match",
    response_model=ExpenseMatchResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_match_expense(req: ExpenseMatchRequest) -> ExpenseMatchResponse:
    return match_expense_invoice(req)


@app.get(
    "/internal/v1/demo/samples",
    response_model=list[DemoSampleDescriptor],
    dependencies=[Depends(verify_internal_secret)],
)
def list_demo_samples() -> list[DemoSampleDescriptor]:
    return [item.descriptor for item in get_demo_samples().values()]


@app.get(
    "/internal/v1/demo/samples/{sample_id}/download",
    dependencies=[Depends(verify_internal_secret)],
)
def download_demo_sample(sample_id: str) -> Response:
    sample = get_demo_samples().get(sample_id)
    if sample is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "SAMPLE_NOT_FOUND", "message": f"Unknown demo sample '{sample_id}'"},
        )
    return Response(
        content=sample.content,
        media_type=sample.descriptor.mimeType,
        headers={"Content-Disposition": f'attachment; filename="{sample.descriptor.filename}"'},
    )
