from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator

DocType = Literal[
    "invoice_xml",
    "invoice_pdf",
    "invoice_image",
    "po_pdf",
    "grn_pdf",
    "delivery_note",
    "supporting_doc",
]

SeverityLevel = Literal["low", "medium", "high", "critical"]

FraudCode = Literal[
    "DUPLICATE_INVOICE",
    "MST_CHECKSUM_INVALID",
    "MST_WATCHLIST_HIT",
    "VAT_FORMULA_MISMATCH",
    "MISSING_DIGITAL_SIGNATURE",
]

BundleRecommendedStatus = Literal[
    "needs_review",
    "discrepancy",
    "fraud_flagged",
    "proposed_approval",
]

MatchOverallStatus = Literal[
    "matched",
    "tolerance_pass",
    "mismatch",
    "fraud_blocked",
]


class OcrBoundingBox(BaseModel):
    id: str
    fieldKey: str
    page: int = Field(default=1, ge=1)
    text: str
    bbox: tuple[float, float, float, float]
    confidence: float = Field(ge=0.0, le=1.0)
    needsReview: bool = False
    source: Literal["measured", "synthetic", "unknown"] = "unknown"
    coordinateSpace: Literal["normalized-top-left"] | None = None
    rotation: int | None = None
    mapping: Literal["unique", "ambiguous", "unmapped"] = "unmapped"


class LineItem(BaseModel):
    lineNo: int = Field(ge=1)
    sku: str = ""
    description: str
    unit: str = "cái"
    quantity: float = 1.0
    unitPriceVnd: int = 0
    vatRate: float = Field(default=10.0, ge=0.0)
    vatAmountVnd: int = 0
    lineTotalVnd: int = 0
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)


class XmlParsedFields(BaseModel):
    invoiceNumber: str = ""
    invoiceSeries: str = ""
    templateCode: str = ""
    taxAuthorityCode: str = ""
    issueDate: str = ""
    sellerName: str = ""
    sellerTaxCode: str = ""
    buyerName: str = ""
    buyerTaxCode: str = ""
    sellerBankAccount: str = ""
    sellerBankName: str = ""
    currency: str = "VND"
    subtotalVnd: int = 0
    discountVnd: int = 0
    feeVnd: int = 0
    vatRate: float = 10.0
    vatAmountVnd: int = 0
    totalVnd: int = 0
    isAdjustment: bool = False
    hasDigitalSignature: bool = False
    signatureValid: bool = False
    signatureSellerSigned: bool = False
    signatureCqtSigned: bool = False
    signatureDigestVerified: bool | None = None
    signatureSubject: str = ""
    vatFormulaValid: bool = True
    lineItems: list[LineItem] = Field(default_factory=list)

    @model_validator(mode="before")
    @classmethod
    def _drop_none_fields(cls, value: Any) -> Any:
        if isinstance(value, dict):
            return {k: v for k, v in value.items() if v is not None}
        return value


class ExtractDocumentRequest(BaseModel):
    filename: str
    mimeType: str = "application/octet-stream"
    docType: DocType
    contentBase64: str


class ExtractDocumentResponse(BaseModel):
    docType: DocType
    extractionProvider: str
    rawText: str = ""
    ocrFields: dict[str, Any] = Field(default_factory=dict)
    fieldConfidences: dict[str, float] = Field(default_factory=dict)
    signatureDetails: dict[str, Any] | None = None
    boundingBoxes: list[OcrBoundingBox] = Field(default_factory=list)
    xmlParsedFields: XmlParsedFields | None = None
    lineItems: list[LineItem] = Field(default_factory=list)
    overallConfidence: float = Field(default=1.0, ge=0.0, le=1.0)
    warnings: list[str] = Field(default_factory=list)


class ReconcileDocumentInput(BaseModel):
    requiredReviewKeys: list[str] | None = None
    confirmedReviewKeys: list[str] = Field(default_factory=list)
    documentId: str
    filename: str
    docType: DocType
    xmlParsedFields: XmlParsedFields | None = None
    ocrFields: dict[str, Any] = Field(default_factory=dict)
    editedFields: dict[str, Any] = Field(default_factory=dict)
    lineItems: list[LineItem] = Field(default_factory=list)
    sha256: str = ""
    boundingBoxes: list[OcrBoundingBox] = Field(default_factory=list)


class PurchaseOrderLineInput(BaseModel):
    id: str | None = None
    lineNo: int = Field(ge=1)
    sku: str = ""
    description: str
    unit: str = "cái"
    quantity: float = Field(ge=0.0)
    unitPriceVnd: int = Field(ge=0)
    vatRate: float = 10.0
    lineTotalVnd: int = Field(ge=0)


class PurchaseOrderInput(BaseModel):
    id: str | None = None
    poNumber: str
    vendorTaxCode: str = ""
    currency: str = "VND"
    subtotalVnd: int
    vatVnd: int
    totalVnd: int
    lineItems: list[PurchaseOrderLineInput] = Field(default_factory=list)


class GrnLineInput(BaseModel):
    id: str | None = None
    poLineItemId: str | None = None
    lineNo: int = Field(ge=1)
    description: str
    receivedQty: float = Field(ge=0.0)
    unit: str = "cái"


class GrnInput(BaseModel):
    id: str | None = None
    grnNumber: str
    warehouse: str = "Kho Trung Tâm"
    lineItems: list[GrnLineInput] = Field(default_factory=list)


class TolerancePolicyInput(BaseModel):
    ocrRequiredThreshold: float = Field(default=85.0, ge=50.0, le=99.0)
    name: str = "Mặc định chuẩn B2B"
    priceTolerancePct: float = Field(default=2.0, ge=0.0)
    qtyTolerancePct: float = Field(default=0.0, ge=0.0)
    amountToleranceVnd: int = Field(default=50000, ge=0)
    autoApproveMaxVnd: int = Field(default=0, ge=0)


class VerifiedBankAccountInput(BaseModel):
    bankName: str = ""
    accountNumber: str
    accountHolder: str = ""
    isVerified: bool = True
    isPrimary: bool = False


class WatchlistItemInput(BaseModel):
    taxCode: str
    companyName: str = ""
    riskLevel: Literal["high", "critical"] = "critical"
    reason: str = ""


class ReconcileBundleRequest(BaseModel):
    bundleId: str
    organizationId: str
    documents: list[ReconcileDocumentInput] = Field(default_factory=list)
    purchaseOrder: PurchaseOrderInput | None = None
    grn: GrnInput | None = None
    tolerancePolicy: TolerancePolicyInput = Field(default_factory=TolerancePolicyInput)
    verifiedBankAccounts: list[VerifiedBankAccountInput] = Field(default_factory=list)
    mstWatchlist: list[WatchlistItemInput] = Field(default_factory=list)
    existingInvoiceKeys: list[str] = Field(default_factory=list)
    existingDocHashes: list[str] = Field(default_factory=list)
    allowLiveLlm: bool = True


class Discrepancy(BaseModel):
    code: str
    severity: SeverityLevel
    field: str
    poValue: Any = None
    grnValue: Any = None
    invoiceValue: Any = None
    deltaVnd: int = 0
    withinTolerance: bool = False
    messageVi: str


class FraudFlag(BaseModel):
    code: FraudCode
    severity: SeverityLevel
    titleVi: str
    detailVi: str
    evidence: dict[str, Any] = Field(default_factory=dict)


class SemanticMatch(BaseModel):
    invoiceLineNo: int
    poLineId: str | None = None
    poLineNo: int | None = None
    grnLineId: str | None = None
    similarityScore: float = Field(ge=0.0, le=1.0)
    status: Literal["matched", "partial", "unmatched"]
    explanationVi: str


class PipelineTraceStep(BaseModel):
    stage: str
    status: Literal["completed", "skipped", "warning"]
    durationMs: int = Field(ge=0)
    provider: str = "deterministic"
    summaryVi: str


class ReconcileBundleResponse(BaseModel):
    recommendedStatus: BundleRecommendedStatus
    overallStatus: MatchOverallStatus
    riskLevel: SeverityLevel
    threeWaySummary: dict[str, Any] = Field(default_factory=dict)
    discrepancies: list[Discrepancy] = Field(default_factory=list)
    fraudFindings: list[FraudFlag] = Field(default_factory=list)
    semanticMatches: list[SemanticMatch] = Field(default_factory=list)
    aiTriageSummary: str = ""
    aiDraftClarification: str = ""
    pipelineTrace: list[PipelineTraceStep] = Field(default_factory=list)


class ShowcaseFileDescriptor(BaseModel):
    filename: str
    docType: DocType
    mimeType: str
    sizeBytes: int


class ShowcaseScenarioDescriptor(BaseModel):
    id: str
    code: str
    titleVi: str
    subtitleVi: str
    descriptionVi: str
    expectedOutcomeVi: str
    highlightTags: list[str] = Field(default_factory=list)
    poNumber: str
    grnNumber: str
    vendorTaxCode: str
    vendorName: str
    files: list[ShowcaseFileDescriptor] = Field(default_factory=list)
