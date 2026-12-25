from __future__ import annotations

import re
from typing import Any, Literal

from pydantic import BaseModel, Field

from .models import FraudFlag


def _normalize_tax_code(raw: str | None) -> str:
    return (raw or "").strip().replace(" ", "")


def _validate_vn_mst(tax_code: str) -> bool:
    cleaned = re.sub(r"\s+", "", (tax_code or "").strip())
    if re.fullmatch(r"\d{10}", cleaned):
        base = cleaned
    elif re.fullmatch(r"\d{10}-\d{3}", cleaned):
        base, branch = cleaned.split("-")
        if branch == "000":
            return False
    else:
        return False
    weights = [31, 29, 23, 19, 17, 13, 7, 5, 3]
    total = sum(int(base[i]) * weights[i] for i in range(9))
    rem = total % 11
    if rem == 0:
        return False
    expected = 10 - rem
    return int(base[9]) == expected


class ExpenseExpectedInput(BaseModel):
    code: str = ""
    expectedSubtotalVnd: int = Field(ge=0)
    expectedVatVnd: int = Field(default=0, ge=0)
    expectedTotalVnd: int = Field(ge=0)
    vendorTaxCode: str = ""
    buyerTaxCode: str = ""
    currency: str = "VND"


class ExpenseExtractedFields(BaseModel):
    invoiceNumber: str = ""
    invoiceSeries: str = ""
    issueDate: str = ""
    sellerTaxCode: str = ""
    buyerTaxCode: str = ""
    subtotalVnd: int = 0
    vatAmountVnd: int = 0
    totalVnd: int = 0


class ExpenseMismatchReason(BaseModel):
    code: str
    field: str
    expected: str | int | None = None
    actual: str | int | None = None
    deltaVnd: int | None = None
    messageVi: str


class ExpenseMatchRequest(BaseModel):
    expected: ExpenseExpectedInput
    extracted: ExpenseExtractedFields
    tolerancePct: float = Field(default=2.0, ge=0.0)
    toleranceVnd: int = Field(default=50000, ge=0)
    runFraudShield: bool = False
    sha256: str = ""
    existingDocHashes: list[str] = Field(default_factory=list)
    existingInvoiceKeys: list[str] = Field(default_factory=list)
    hasDigitalSignature: bool | None = None
    watchlistTaxCodes: list[str] = Field(default_factory=list)


class ExpenseMatchResponse(BaseModel):
    matchStatus: Literal["matched", "mismatch"]
    mismatchReasons: list[ExpenseMismatchReason] = Field(default_factory=list)
    fraudFindings: list[FraudFlag] = Field(default_factory=list)
    withinTolerance: bool = True
    deltaTotalVnd: int = 0
    fieldsChecked: int = 8


def _is_within_tolerance(expected: int, actual: int, tol_pct: float, tol_vnd: int) -> bool:
    delta = abs(actual - expected)
    if delta == 0:
        return True
    if expected == 0:
        return delta <= tol_vnd
    pct_cap = abs(expected) * (tol_pct / 100.0)
    if tol_vnd > 0 and tol_pct > 0:
        effective_cap = min(float(tol_vnd), pct_cap)
    else:
        effective_cap = max(float(tol_vnd), pct_cap)
    return delta <= effective_cap


def match_expense_invoice(req: ExpenseMatchRequest) -> ExpenseMatchResponse:
    exp = req.expected
    ext = req.extracted
    reasons: list[ExpenseMismatchReason] = []
    fraud_findings: list[FraudFlag] = []

    # Mandatory presence checks among the 8 core invoice fields
    if not ext.invoiceNumber.strip():
        reasons.append(
            ExpenseMismatchReason(
                code="MISSING_INVOICE_NUMBER",
                field="invoiceNumber",
                expected="Bắt buộc",
                actual=None,
                messageVi="Thiếu số hóa đơn trên chứng từ trích xuất.",
            )
        )
    if not ext.invoiceSeries.strip():
        reasons.append(
            ExpenseMismatchReason(
                code="MISSING_INVOICE_SERIES",
                field="invoiceSeries",
                expected="Bắt buộc",
                actual=None,
                messageVi="Thiếu ký hiệu hóa đơn trên chứng từ trích xuất.",
            )
        )
    if not ext.issueDate.strip():
        reasons.append(
            ExpenseMismatchReason(
                code="MISSING_ISSUE_DATE",
                field="issueDate",
                expected="Bắt buộc",
                actual=None,
                messageVi="Thiếu ngày lập hóa đơn trên chứng từ trích xuất.",
            )
        )

    # Tax codes
    exp_seller = _normalize_tax_code(exp.vendorTaxCode)
    act_seller = _normalize_tax_code(ext.sellerTaxCode)
    if exp_seller and act_seller and exp_seller != act_seller:
        reasons.append(
            ExpenseMismatchReason(
                code="SELLER_TAX_CODE_MISMATCH",
                field="sellerTaxCode",
                expected=exp_seller,
                actual=act_seller,
                messageVi=f"MST bên bán trên hóa đơn ({act_seller}) không khớp nhà cung cấp ({exp_seller}).",
            )
        )
    elif exp_seller and not act_seller:
        reasons.append(
            ExpenseMismatchReason(
                code="MISSING_SELLER_TAX_CODE",
                field="sellerTaxCode",
                expected=exp_seller,
                actual=None,
                messageVi="Không trích xuất được MST bên bán.",
            )
        )

    exp_buyer = _normalize_tax_code(exp.buyerTaxCode)
    act_buyer = _normalize_tax_code(ext.buyerTaxCode)
    if exp_buyer and not act_buyer:
        reasons.append(
            ExpenseMismatchReason(
                code="MISSING_BUYER_TAX_CODE",
                field="buyerTaxCode",
                expected=exp_buyer,
                actual=None,
                messageVi=f"Không trích xuất được MST bên mua (yêu cầu khớp {exp_buyer}).",
            )
        )
    elif exp_buyer and act_buyer and exp_buyer != act_buyer:
        reasons.append(
            ExpenseMismatchReason(
                code="BUYER_TAX_CODE_MISMATCH",
                field="buyerTaxCode",
                expected=exp_buyer,
                actual=act_buyer,
                messageVi=f"MST bên mua trên hóa đơn ({act_buyer}) không khớp doanh nghiệp ({exp_buyer}).",
            )
        )

    # Amounts (2% / 50.000đ tolerance)
    if not _is_within_tolerance(exp.expectedSubtotalVnd, ext.subtotalVnd, req.tolerancePct, req.toleranceVnd):
        delta = ext.subtotalVnd - exp.expectedSubtotalVnd
        reasons.append(
            ExpenseMismatchReason(
                code="SUBTOTAL_MISMATCH",
                field="subtotalVnd",
                expected=exp.expectedSubtotalVnd,
                actual=ext.subtotalVnd,
                deltaVnd=delta,
                messageVi=f"Tiền trước thuế ({ext.subtotalVnd:,}đ) lệch dự kiến ({exp.expectedSubtotalVnd:,}đ) vượt dung sai.",
            )
        )

    if not _is_within_tolerance(exp.expectedVatVnd, ext.vatAmountVnd, req.tolerancePct, req.toleranceVnd):
        delta = ext.vatAmountVnd - exp.expectedVatVnd
        reasons.append(
            ExpenseMismatchReason(
                code="VAT_MISMATCH",
                field="vatAmountVnd",
                expected=exp.expectedVatVnd,
                actual=ext.vatAmountVnd,
                deltaVnd=delta,
                messageVi=f"Tiền thuế GTGT ({ext.vatAmountVnd:,}đ) lệch dự kiến ({exp.expectedVatVnd:,}đ) vượt dung sai.",
            )
        )

    delta_total = ext.totalVnd - exp.expectedTotalVnd
    if not _is_within_tolerance(exp.expectedTotalVnd, ext.totalVnd, req.tolerancePct, req.toleranceVnd):
        reasons.append(
            ExpenseMismatchReason(
                code="TOTAL_MISMATCH",
                field="totalVnd",
                expected=exp.expectedTotalVnd,
                actual=ext.totalVnd,
                deltaVnd=delta_total,
                messageVi=f"Tổng tiền ({ext.totalVnd:,}đ) lệch chi phí dự kiến ({exp.expectedTotalVnd:,}đ) vượt dung sai {req.tolerancePct:.0f}% / {req.toleranceVnd:,}đ.",
            )
        )

    # Optional Fraud Shield adapter
    if req.runFraudShield:
        if act_seller and not _validate_vn_mst(act_seller):
            fraud_findings.append(
                FraudFlag(
                    code="MST_CHECKSUM_INVALID",
                    severity="high",
                    titleVi="MST bên bán sai chữ số kiểm tra mod-11",
                    detailVi=f"MST '{act_seller}' không hợp lệ theo chuẩn kiểm tra Bộ Tài chính.",
                    evidence={"sellerTaxCode": act_seller},
                )
            )
        clean_watch = {_normalize_tax_code(x).split("-")[0] for x in req.watchlistTaxCodes if x}
        if act_seller and act_seller.split("-")[0] in clean_watch:
            fraud_findings.append(
                FraudFlag(
                    code="MST_WATCHLIST_HIT",
                    severity="critical",
                    titleVi="MST bên bán nằm trong danh sách cảnh báo (Watchlist)",
                    detailVi=f"MST '{act_seller}' trùng danh sách rủi ro.",
                    evidence={"sellerTaxCode": act_seller},
                )
            )
        if (ext.subtotalVnd != 0 or ext.vatAmountVnd != 0 or ext.totalVnd != 0) and abs(
            (ext.subtotalVnd + ext.vatAmountVnd) - ext.totalVnd
        ) > 2:
            fraud_findings.append(
                FraudFlag(
                    code="VAT_FORMULA_MISMATCH",
                    severity="high",
                    titleVi="Sai lệch công thức tiền hàng + VAT ≠ tổng tiền",
                    detailVi=f"{ext.subtotalVnd:,} + {ext.vatAmountVnd:,} ≠ {ext.totalVnd:,}.",
                    evidence={
                        "subtotalVnd": ext.subtotalVnd,
                        "vatAmountVnd": ext.vatAmountVnd,
                        "totalVnd": ext.totalVnd,
                    },
                )
            )
        if req.hasDigitalSignature is False:
            fraud_findings.append(
                FraudFlag(
                    code="MISSING_DIGITAL_SIGNATURE",
                    severity="high",
                    titleVi="Hóa đơn XML thiếu chữ ký số <DSCKS>",
                    detailVi="Tệp hóa đơn điện tử không chứa chữ ký số hợp lệ.",
                    evidence={},
                )
            )
        inv_key = f"{act_seller}|{ext.invoiceSeries.strip()}|{ext.invoiceNumber.strip()}" if act_seller and ext.invoiceNumber.strip() else ""
        if (req.sha256 and req.sha256 in req.existingDocHashes) or (inv_key and inv_key in req.existingInvoiceKeys):
            fraud_findings.append(
                FraudFlag(
                    code="DUPLICATE_INVOICE",
                    severity="critical",
                    titleVi="Phát hiện hóa đơn trùng lặp",
                    detailVi=f"Hóa đơn {ext.invoiceNumber} hoặc mã băm SHA-256 đã tồn tại trong hệ thống.",
                    evidence={"invoiceKey": inv_key, "sha256": req.sha256},
                )
            )

    match_status: Literal["matched", "mismatch"] = "matched" if not reasons else "mismatch"
    return ExpenseMatchResponse(
        matchStatus=match_status,
        mismatchReasons=reasons,
        fraudFindings=fraud_findings,
        withinTolerance=not reasons,
        deltaTotalVnd=delta_total,
        fieldsChecked=8,
    )
