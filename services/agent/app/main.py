from __future__ import annotations

import json
from typing import Iterator

from fastapi import Depends, FastAPI, HTTPException, Response, status
from fastapi.responses import StreamingResponse

from .reconciliation.document_extractor import extract_document, get_tesseract_status
from .reconciliation.expense_matcher import (
    ExpenseMatchRequest,
    ExpenseMatchResponse,
    match_expense_invoice,
)
from .reconciliation.graph import run_reconcile_pipeline, stream_reconcile_pipeline
from .reconciliation.llm_client import default_llm_client
from .reconciliation.models import (
    ExtractDocumentRequest,
    ExtractDocumentResponse,
    ReconcileBundleRequest,
    ReconcileBundleResponse,
    ShowcaseScenarioDescriptor,
)
from .reconciliation.sample_generator import get_scenarios
from .security import verify_internal_secret

app = FastAPI(
    title="Verune B2B Invoice & Document Reconciliation Agent Service",
    version="1.0.0",
)


@app.get("/health")
def health() -> dict:
    tesseract_ok, langs = get_tesseract_status()
    return {
        "status": "ok",
        "service": "verune-reconciliation-agent",
        "contractVersion": "1.0.0",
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


@app.post(
    "/internal/v1/reconciliation/evaluate",
    response_model=ReconcileBundleResponse,
    dependencies=[Depends(verify_internal_secret)],
)
def post_evaluate_bundle(req: ReconcileBundleRequest) -> ReconcileBundleResponse:
    try:
        return run_reconcile_pipeline(req)
    except ValueError as err:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "RECONCILIATION_EVAL_ERROR", "message": str(err)},
        ) from err


@app.post(
    "/internal/v1/reconciliation/evaluate/stream",
    dependencies=[Depends(verify_internal_secret)],
)
def post_evaluate_bundle_stream(req: ReconcileBundleRequest) -> StreamingResponse:
    def event_generator() -> Iterator[str]:
        try:
            for event_name, payload in stream_reconcile_pipeline(req):
                encoded = json.dumps(payload, ensure_ascii=False)
                yield f"event: {event_name}\ndata: {encoded}\n\n"
        except Exception as err:
            err_payload = json.dumps(
                {
                    "type": "error",
                    "code": "STREAM_PIPELINE_ERROR",
                    "message": str(err),
                },
                ensure_ascii=False,
            )
            yield f"event: error\ndata: {err_payload}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.get(
    "/internal/v1/showcase/scenarios",
    response_model=list[ShowcaseScenarioDescriptor],
    dependencies=[Depends(verify_internal_secret)],
)
def get_showcase_scenarios() -> list[ShowcaseScenarioDescriptor]:
    scenarios = get_scenarios()
    return [sc.descriptor for sc in scenarios.values()]


@app.get(
    "/internal/v1/showcase/scenarios/{scenario_id}/download/{filename}",
    dependencies=[Depends(verify_internal_secret)],
)
def download_showcase_file(scenario_id: str, filename: str) -> Response:
    scenarios = get_scenarios()
    scenario = scenarios.get(scenario_id)
    if scenario is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "SCENARIO_NOT_FOUND", "message": f"Unknown scenario '{scenario_id}'"},
        )
    if "/" in filename or "\\" in filename or ".." in filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "INVALID_FILENAME", "message": "Invalid filename"},
        )
    sample_file = scenario.files.get(filename)
    if sample_file is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "FILE_NOT_FOUND", "message": f"Unknown file '{filename}' in '{scenario_id}'"},
        )
    return Response(
        content=sample_file.content,
        media_type=sample_file.mimeType,
        headers={"Content-Disposition": f'attachment; filename="{sample_file.filename}"'},
    )
