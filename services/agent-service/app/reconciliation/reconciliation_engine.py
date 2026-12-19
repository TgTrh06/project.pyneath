from __future__ import annotations

import re
from typing import Any

from .models import (
    BundleRecommendedStatus,
    Discrepancy,
    FraudFlag,
    LineItem,
    MatchOverallStatus,
    ReconcileBundleRequest,
    ReconcileDocumentInput,
    SemanticMatch,
    SeverityLevel,
)

from .xml_parser import _parse_int_vnd

# Official Vietnamese Ministry of Finance (TT105/2020) 9 weights for 10-digit MST check digit
MST_WEIGHTS = (31, 29, 23, 19, 17, 13, 7, 5, 3)


def _coerce_int_vnd(val: Any) -> int | None:
    if val is None or isinstance(val, bool):
        return None
    if isinstance(val, int):
        return val
    if isinstance(val, float):
        return int(round(val))
    if isinstance(val, str):
        cleaned = val.strip()
        if not cleaned:
            return None
        try:
            return _parse_int_vnd(cleaned, 0)
        except Exception:
            return None
    return None


def normalize_mst(raw: str | None) -> str:
    if not raw:
        return ""
    return re.sub(r"\s+", "", raw.strip())


def compute_vn_mst_check_digit(prefix9: str) -> str:
    """Computes the 10th check digit for a 9-digit Vietnamese MST prefix."""
    if not re.fullmatch(r"\d{9}", prefix9):
        raise ValueError("prefix9 must be exactly 9 digits")
    total = sum(int(prefix9[i]) * MST_WEIGHTS[i] for i in range(9))
    rem = total % 11
    if rem == 0:
        raise ValueError("Invalid 9-digit MST prefix (mod 11 == 0 has no single check digit)")
    return str(10 - rem)


def validate_vn_mst(mst: str | None) -> bool:
    """Validates 10-digit (XXXXXXXXXX) and 13-digit (XXXXXXXXXX-XXX) Vietnamese tax IDs."""
    cleaned = normalize_mst(mst)
    if not cleaned:
        return False

    if re.fullmatch(r"\d{10}", cleaned):
        base10 = cleaned
    elif re.fullmatch(r"\d{10}-\d{3}", cleaned):
        base10, branch = cleaned.split("-")
        if branch == "000":
            return False
    else:
        return False

    total = sum(int(base10[i]) * MST_WEIGHTS[i] for i in range(9))
    rem = total % 11
    if rem == 0:
        return False
    expected_check = 10 - rem
    return int(base10[9]) == expected_check


def normalize_bank_account(raw: str | None) -> str:
    if not raw:
        return ""
    return re.sub(r"[\s\-]+", "", raw.strip()).upper()


def _resolve_doc_effective_fields(doc: ReconcileDocumentInput) -> dict[str, Any]:
    merged: dict[str, Any] = {}
    if doc.xmlParsedFields is not None:
        merged.update(doc.xmlParsedFields.model_dump())
    if doc.ocrFields:
        for k, v in doc.ocrFields.items():
            if v is not None and v != "":
                merged[k] = v
    if doc.editedFields:
        for k, v in doc.editedFields.items():
            if v is not None and v != "":
                merged[k] = v
    if merged.get("vendorTaxCode") and not merged.get("sellerTaxCode"):
        merged["sellerTaxCode"] = merged["vendorTaxCode"]
    if merged.get("sellerTaxCode") and not merged.get("vendorTaxCode"):
        merged["vendorTaxCode"] = merged["sellerTaxCode"]
    return merged


def _resolve_doc_line_items(doc: ReconcileDocumentInput) -> list[LineItem]:
    edited_lines = doc.editedFields.get("lineItems") if doc.editedFields else None
    if isinstance(edited_lines, list) and edited_lines:
        parsed: list[LineItem] = []
        for idx, item in enumerate(edited_lines, start=1):
            if isinstance(item, LineItem):
                parsed.append(item)
            elif isinstance(item, dict):
                try:
                    qty = float(item.get("quantity", 1.0))
                    price = int(item.get("unitPriceVnd", 0))
                    vr = float(item.get("vatRate", 10.0))
                    total = int(item.get("lineTotalVnd", round(qty * price)))
                    parsed.append(
                        LineItem(
                            lineNo=int(item.get("lineNo", idx)),
                            sku=str(item.get("sku", "")),
                            description=str(item.get("description", f"Mục {idx}")),
                            unit=str(item.get("unit", "cái")),
                            quantity=qty,
                            unitPriceVnd=price,
                            vatRate=vr,
                            vatAmountVnd=int(item.get("vatAmountVnd", round(total * vr / 100.0))),
                            lineTotalVnd=total,
                            confidence=1.0,
                        )
                    )
                except Exception:
                    continue
        if parsed:
            return parsed
    if doc.lineItems:
        return doc.lineItems
    if doc.xmlParsedFields and doc.xmlParsedFields.lineItems:
        return doc.xmlParsedFields.lineItems
    return []


def select_primary_invoice_fields(
    documents: list[ReconcileDocumentInput],
) -> tuple[dict[str, Any], list[LineItem]]:
    """Selects primary invoice fields with precedence: editedFields -> xml -> pdf -> image."""
    priority = {"invoice_xml": 0, "invoice_pdf": 1, "invoice_image": 2}
    invoice_docs = [
        d for d in documents if d.docType in ("invoice_xml", "invoice_pdf", "invoice_image")
    ]
    if not invoice_docs:
        invoice_docs = list(documents)
    invoice_docs.sort(key=lambda d: priority.get(d.docType, 9))

    combined: dict[str, Any] = {}
    lines: list[LineItem] = []

    # Populate from lowest priority up so XML + editedFields win cleanly
    for doc in reversed(invoice_docs):
        eff = _resolve_doc_effective_fields(doc)
        for k, v in eff.items():
            if k == "lineItems":
                continue
            if v is not None and v != "":
                combined[k] = v
        doc_lines = _resolve_doc_line_items(doc)
        if doc_lines:
            lines = doc_lines

    # Re-apply explicit editedFields on top of everything
    for doc in invoice_docs:
        if doc.editedFields:
            for k, v in doc.editedFields.items():
                if k == "lineItems":
                    continue
                if v is not None and v != "":
                    combined[k] = v

    return combined, lines


def evaluate_fraud_shield(
    req: ReconcileBundleRequest,
    primary_fields: dict[str, Any],
    primary_lines: list[LineItem],
) -> list[FraudFlag]:
    findings: list[FraudFlag] = []

    xml_docs = [d for d in req.documents if d.docType == "invoice_xml" and d.xmlParsedFields is not None]
    visual_docs = [
        d for d in req.documents if d.docType in ("invoice_pdf", "invoice_image")
    ]

    # 1. XML vs PDF/Image Tamper Detection
    if xml_docs and visual_docs:
        xml = xml_docs[0].xmlParsedFields
        assert xml is not None
        for vdoc in visual_docs:
            vfields = _resolve_doc_effective_fields(vdoc)
            tamper_diffs: dict[str, dict[str, Any]] = {}

            v_total = _coerce_int_vnd(vfields.get("totalVnd"))
            if v_total is not None and v_total != 0:
                if abs(v_total - xml.totalVnd) > 2:
                    tamper_diffs["totalVnd"] = {"xml": xml.totalVnd, "visual": v_total}

            v_sub = _coerce_int_vnd(vfields.get("subtotalVnd"))
            if v_sub is not None and v_sub != 0:
                if abs(v_sub - xml.subtotalVnd) > 2:
                    tamper_diffs["subtotalVnd"] = {"xml": xml.subtotalVnd, "visual": v_sub}

            v_mst = normalize_mst(str(vfields.get("sellerTaxCode") or vfields.get("vendorTaxCode") or ""))
            if v_mst and normalize_mst(xml.sellerTaxCode) and v_mst != normalize_mst(xml.sellerTaxCode):
                tamper_diffs["sellerTaxCode"] = {"xml": xml.sellerTaxCode, "visual": v_mst}

            v_bank = normalize_bank_account(str(vfields.get("sellerBankAccount") or ""))
            x_bank = normalize_bank_account(xml.sellerBankAccount)
            if v_bank and x_bank and v_bank != x_bank:
                tamper_diffs["sellerBankAccount"] = {
                    "xml": xml.sellerBankAccount,
                    "visual": vfields.get("sellerBankAccount"),
                }

            v_inv_no = str(vfields.get("invoiceNumber") or "").strip()
            if v_inv_no and xml.invoiceNumber and v_inv_no != xml.invoiceNumber.strip():
                tamper_diffs["invoiceNumber"] = {"xml": xml.invoiceNumber, "visual": v_inv_no}

            v_lines = _resolve_doc_line_items(vdoc)
            if v_lines and xml.lineItems:
                v_line_sum = sum(l.lineTotalVnd for l in v_lines)
                x_line_sum = sum(l.lineTotalVnd for l in xml.lineItems)
                if abs(v_line_sum - x_line_sum) > 2:
                    tamper_diffs["lineTotalsSumVnd"] = {"xml": x_line_sum, "visual": v_line_sum}
                if len(v_lines) != len(xml.lineItems):
                    tamper_diffs["lineItemsCount"] = {"xml": len(xml.lineItems), "visual": len(v_lines)}
                xml_by_no = {l.lineNo: l for l in xml.lineItems}
                per_line_diffs: list[dict[str, Any]] = []
                for idx, vl in enumerate(v_lines, start=1):
                    xl = xml_by_no.get(vl.lineNo) or (xml.lineItems[idx - 1] if idx - 1 < len(xml.lineItems) else None)
                    if xl is None:
                        continue
                    if (
                        abs(vl.lineTotalVnd - xl.lineTotalVnd) > 2
                        or abs(vl.unitPriceVnd - xl.unitPriceVnd) > 2
                        or abs(vl.quantity - xl.quantity) > 1e-4
                    ):
                        per_line_diffs.append(
                            {
                                "lineNo": xl.lineNo,
                                "xml": {
                                    "quantity": xl.quantity,
                                    "unitPriceVnd": xl.unitPriceVnd,
                                    "lineTotalVnd": xl.lineTotalVnd,
                                },
                                "visual": {
                                    "quantity": vl.quantity,
                                    "unitPriceVnd": vl.unitPriceVnd,
                                    "lineTotalVnd": vl.lineTotalVnd,
                                },
                            }
                        )
                if per_line_diffs:
                    tamper_diffs["lineItemsDiff"] = per_line_diffs

            if tamper_diffs:
                findings.append(
                    FraudFlag(
                        code="XML_PDF_TAMPER",
                        severity="critical",
                        titleVi="Phát hiện chỉnh sửa giữa bản PDF/ảnh và XML hóa đơn gốc",
                        detailVi=(
                            f"Tệp '{vdoc.filename}' có dữ liệu sai khác so với XML ký số gốc "
                            f"ở các trường: {', '.join(tamper_diffs.keys())}."
                        ),
                        evidence={"document": vdoc.filename, "diffs": tamper_diffs},
                    )
                )

    # 2. Digital Signature Check on XML
    for xdoc in xml_docs:
        xml = xdoc.xmlParsedFields
        assert xml is not None
        if not xml.hasDigitalSignature or not xml.signatureValid:
            findings.append(
                FraudFlag(
                    code="MISSING_DIGITAL_SIGNATURE",
                    severity="high",
                    titleVi="Hóa đơn XML thiếu hoặc không hợp lệ chữ ký số <DSCKS>",
                    detailVi=(
                        f"Tệp '{xdoc.filename}' không có chữ ký số XMLDSig hợp lệ trong thẻ <DSCKS>."
                    ),
                    evidence={
                        "document": xdoc.filename,
                        "hasDigitalSignature": xml.hasDigitalSignature,
                        "signatureValid": xml.signatureValid,
                    },
                )
            )

    # 3. VAT Formula Check
    vat_mismatch_evidence: dict[str, Any] = {}
    for xdoc in xml_docs:
        if xdoc.xmlParsedFields and not xdoc.xmlParsedFields.vatFormulaValid:
            vat_mismatch_evidence["xmlFormulaValid"] = False
            vat_mismatch_evidence["xmlTotals"] = {
                "subtotalVnd": xdoc.xmlParsedFields.subtotalVnd,
                "vatRate": xdoc.xmlParsedFields.vatRate,
                "vatAmountVnd": xdoc.xmlParsedFields.vatAmountVnd,
                "totalVnd": xdoc.xmlParsedFields.totalVnd,
            }
    sub_i = _coerce_int_vnd(primary_fields.get("subtotalVnd"))
    vat_i = _coerce_int_vnd(primary_fields.get("vatAmountVnd"))
    tot_i = _coerce_int_vnd(primary_fields.get("totalVnd"))
    vr_val = float(primary_fields.get("vatRate", 10.0))
    has_vat_edit = any(
        k in (d.editedFields or {})
        for d in req.documents
        for k in ("subtotalVnd", "vatAmountVnd", "totalVnd", "vatRate")
    )
    if sub_i is not None and vat_i is not None and tot_i is not None:
        if sub_i < 0 or vat_i < 0 or tot_i < 0:
            vat_mismatch_evidence["negativeMonetaryTotal"] = {
                "subtotalVnd": sub_i,
                "vatAmountVnd": vat_i,
                "totalVnd": tot_i,
            }
        elif sub_i > 0 and tot_i > 0:
            if abs((sub_i + vat_i) - tot_i) > 2:
                vat_mismatch_evidence["totalAdditionDeltaVnd"] = tot_i - (sub_i + vat_i)
            if not xml_docs or has_vat_edit:
                expected_vat_by_rate = (
                    sum(int(round(l.lineTotalVnd * l.vatRate / 100.0)) for l in primary_lines)
                    if primary_lines
                    else int(round(sub_i * vr_val / 100.0))
                )
                tol = max(2, len(primary_lines) * 2)
                if abs(expected_vat_by_rate - vat_i) > tol:
                    vat_mismatch_evidence["expectedVatVnd"] = expected_vat_by_rate
                    vat_mismatch_evidence["actualVatVnd"] = vat_i

    if vat_mismatch_evidence:
        findings.append(
            FraudFlag(
                code="VAT_FORMULA_MISMATCH",
                severity="high",
                titleVi="Sai lệch công thức tính thuế GTGT",
                detailVi="Tổng tiền hàng, tiền thuế GTGT và tổng thanh toán không khớp công thức NĐ123 (sai số > 2 VND).",
                evidence=vat_mismatch_evidence,
            )
        )

    # 4. VN MST Checksum & Watchlist Shield
    mst = normalize_mst(
        str(
            primary_fields.get("sellerTaxCode")
            or primary_fields.get("vendorTaxCode")
            or (req.purchaseOrder.vendorTaxCode if req.purchaseOrder else "")
        )
    )
    if mst:
        if not validate_vn_mst(mst):
            findings.append(
                FraudFlag(
                    code="MST_CHECKSUM_INVALID",
                    severity="high",
                    titleVi="Mã số thuế (MST) không hợp lệ theo chuẩn kiểm tra Bộ Tài chính",
                    detailVi=(
                        f"MST '{mst}' không vượt qua thuật toán kiểm tra chữ số kiểm soát mod-11 (10/13 chữ số)."
                    ),
                    evidence={"taxCode": mst},
                )
            )

        base_mst = mst.split("-")[0]
        for watch in req.mstWatchlist:
            w_norm = normalize_mst(watch.taxCode)
            if w_norm and (w_norm == mst or w_norm.split("-")[0] == base_mst):
                findings.append(
                    FraudFlag(
                        code="MST_WATCHLIST_HIT",
                        severity=watch.riskLevel,
                        titleVi="MST nằm trong danh sách cảnh báo rủi ro (Watchlist)",
                        detailVi=(
                            f"MST '{mst}' trùng khớp danh sách cảnh báo ({watch.companyName or 'N/A'}): "
                            f"{watch.reason or 'Rủi ro gian lận / bỏ trốn'}."
                        ),
                        evidence={
                            "taxCode": mst,
                            "watchlistCompany": watch.companyName,
                            "riskLevel": watch.riskLevel,
                            "reason": watch.reason,
                        },
                    )
                )
                break

    # 5. BEC Bank Account Change Shield
    inv_bank = normalize_bank_account(str(primary_fields.get("sellerBankAccount") or ""))
    if inv_bank and req.verifiedBankAccounts:
        verified_numbers = {
            normalize_bank_account(b.accountNumber)
            for b in req.verifiedBankAccounts
            if b.isVerified
        }
        if inv_bank not in verified_numbers:
            findings.append(
                FraudFlag(
                    code="BANK_ACCOUNT_CHANGED",
                    severity="critical",
                    titleVi="Cảnh báo BEC: Số tài khoản thụ hưởng khác danh sách đã xác minh",
                    detailVi=(
                        f"Hóa đơn yêu cầu chuyển khoản vào STK '{primary_fields.get('sellerBankAccount')}', "
                        f"không khớp bất kỳ tài khoản đã xác minh nào của nhà cung cấp."
                    ),
                    evidence={
                        "invoiceBankAccount": primary_fields.get("sellerBankAccount"),
                        "verifiedBankAccounts": [b.accountNumber for b in req.verifiedBankAccounts if b.isVerified],
                    },
                )
            )

    # 6. Duplicate Invoice Detection
    inv_series = str(primary_fields.get("invoiceSeries") or "").strip()
    inv_no = str(primary_fields.get("invoiceNumber") or "").strip()
    composite_key = f"{mst}|{inv_series}|{inv_no}" if (mst and inv_no) else ""
    existing_keys_norm = {k.strip() for k in req.existingInvoiceKeys if k.strip()}
    existing_hashes_norm = {h.strip().lower() for h in req.existingDocHashes if h.strip()}

    dup_hashes = [
        d.sha256 for d in req.documents if d.sha256 and d.sha256.strip().lower() in existing_hashes_norm
    ]
    key_dup = bool(composite_key and composite_key in existing_keys_norm)
    if key_dup or dup_hashes:
        findings.append(
            FraudFlag(
                code="DUPLICATE_INVOICE",
                severity="high",
                titleVi="Phát hiện hóa đơn trùng lặp trong hệ thống",
                detailVi=(
                    f"Hóa đơn số '{inv_no}' (Ký hiệu '{inv_series}', MST '{mst}') "
                    "hoặc mã băm SHA-256 tài liệu đã tồn tại trước đó."
                ),
                evidence={
                    "invoiceKey": composite_key,
                    "duplicateKey": key_dup,
                    "duplicateHashes": dup_hashes,
                },
            )
        )

    return findings


def evaluate_three_way_match(
    req: ReconcileBundleRequest,
    primary_fields: dict[str, Any],
    primary_lines: list[LineItem],
    semantic_matches: list[SemanticMatch],
) -> tuple[list[Discrepancy], dict[str, Any]]:
    discrepancies: list[Discrepancy] = []
    po = req.purchaseOrder
    grn = req.grn
    policy = req.tolerancePolicy

    if po is None:
        summary = {
            "poMatched": False,
            "grnMatched": grn is not None,
            "invoiceSubtotalVnd": primary_fields.get("subtotalVnd", 0),
            "invoiceTotalVnd": primary_fields.get("totalVnd", 0),
            "matchedLinesCount": 0,
            "totalInvoiceLines": len(primary_lines),
        }
        return discrepancies, summary

    # Currency check
    inv_curr = str(primary_fields.get("currency") or "VND").upper()
    if inv_curr != po.currency.upper():
        discrepancies.append(
            Discrepancy(
                code="CURRENCY_MISMATCH",
                severity="high",
                field="currency",
                poValue=po.currency,
                grnValue=po.currency,
                invoiceValue=inv_curr,
                deltaVnd=0,
                withinTolerance=False,
                messageVi=f"Loại tiền tệ hóa đơn ({inv_curr}) không khớp với PO ({po.currency}).",
            )
        )

    po_by_no = {line.lineNo: line for line in po.lineItems}
    po_by_id = {line.id: line for line in po.lineItems if line.id}
    grn_by_po_id = {line.poLineItemId: line for line in (grn.lineItems if grn else []) if line.poLineItemId}
    grn_by_id = {line.id: line for line in (grn.lineItems if grn else []) if line.id}
    grn_by_no = {line.lineNo: line for line in (grn.lineItems if grn else [])}

    sem_by_inv_no = {m.invoiceLineNo: m for m in semantic_matches}

    qty_tol_ratio = policy.qtyTolerancePct / 100.0
    price_tol_ratio = policy.priceTolerancePct / 100.0
    matched_lines_count = 0

    for inv_line in primary_lines:
        sem = sem_by_inv_no.get(inv_line.lineNo)
        po_line = None
        if sem:
            if sem.poLineId and sem.poLineId in po_by_id:
                po_line = po_by_id[sem.poLineId]
            elif sem.poLineNo and sem.poLineNo in po_by_no:
                po_line = po_by_no[sem.poLineNo]
        if po_line is None and (sem is None or sem.status != "unmatched"):
            po_line = po_by_no.get(inv_line.lineNo)

        if po_line is None:
            discrepancies.append(
                Discrepancy(
                    code="UNMATCHED_INVOICE_LINE",
                    severity="high",
                    field=f"lineItems[{inv_line.lineNo}]",
                    poValue=None,
                    grnValue=None,
                    invoiceValue=inv_line.description,
                    deltaVnd=inv_line.lineTotalVnd,
                    withinTolerance=False,
                    messageVi=(
                        f"Dòng #{inv_line.lineNo} ('{inv_line.description}') không tìm thấy mặt hàng tương ứng trên PO {po.poNumber}."
                    ),
                )
            )
            continue

        matched_lines_count += 1
        grn_line = None
        if sem and sem.grnLineId and sem.grnLineId in grn_by_id:
            grn_line = grn_by_id[sem.grnLineId]
        elif po_line.id and po_line.id in grn_by_po_id:
            grn_line = grn_by_po_id[po_line.id]
        elif po_line.lineNo in grn_by_no:
            grn_line = grn_by_no[po_line.lineNo]

        # Qty vs GRN & PO
        if grn_line is not None:
            allowed_grn_qty = grn_line.receivedQty * (1.0 + qty_tol_ratio)
            if inv_line.quantity > allowed_grn_qty + 1e-6:
                qty_delta = inv_line.quantity - grn_line.receivedQty
                discrepancies.append(
                    Discrepancy(
                        code="QTY_EXCEEDS_GRN",
                        severity="high",
                        field=f"lineItems[{inv_line.lineNo}].quantity",
                        poValue=po_line.quantity,
                        grnValue=grn_line.receivedQty,
                        invoiceValue=inv_line.quantity,
                        deltaVnd=int(round(qty_delta * inv_line.unitPriceVnd)),
                        withinTolerance=False,
                        messageVi=(
                            f"Dòng #{inv_line.lineNo} ({inv_line.description}): SL hóa đơn ({inv_line.quantity:g}) "
                            f"vượt quá SL thực nhận kho GRN ({grn_line.receivedQty:g})."
                        ),
                    )
                )
        elif abs(inv_line.quantity - po_line.quantity) > po_line.quantity * qty_tol_ratio + 1e-6:
            within_qty = abs(inv_line.quantity - po_line.quantity) <= po_line.quantity * qty_tol_ratio + 1e-6
            discrepancies.append(
                Discrepancy(
                    code="QTY_PO_MISMATCH",
                    severity="low" if within_qty else "high",
                    field=f"lineItems[{inv_line.lineNo}].quantity",
                    poValue=po_line.quantity,
                    grnValue=None,
                    invoiceValue=inv_line.quantity,
                    deltaVnd=int(round((inv_line.quantity - po_line.quantity) * po_line.unitPriceVnd)),
                    withinTolerance=within_qty,
                    messageVi=(
                        f"Dòng #{inv_line.lineNo}: SL hóa đơn ({inv_line.quantity:g}) khác SL PO ({po_line.quantity:g})."
                    ),
                )
            )

        # Also check PO qty upper bound when GRN equals or differs
        if grn_line is not None and abs(inv_line.quantity - po_line.quantity) > po_line.quantity * qty_tol_ratio + 1e-6:
            # Only emit separate PO mismatch if not already flagged by QTY_EXCEEDS_GRN
            if not any(d.code == "QTY_EXCEEDS_GRN" and d.field == f"lineItems[{inv_line.lineNo}].quantity" for d in discrepancies):
                discrepancies.append(
                    Discrepancy(
                        code="QTY_PO_MISMATCH",
                        severity="medium",
                        field=f"lineItems[{inv_line.lineNo}].quantity",
                        poValue=po_line.quantity,
                        grnValue=grn_line.receivedQty,
                        invoiceValue=inv_line.quantity,
                        deltaVnd=int(round((inv_line.quantity - po_line.quantity) * po_line.unitPriceVnd)),
                        withinTolerance=False,
                        messageVi=(
                            f"Dòng #{inv_line.lineNo}: SL hóa đơn ({inv_line.quantity:g}) lệch so với PO ({po_line.quantity:g})."
                        ),
                    )
                )

        # Unit Price vs PO
        if inv_line.unitPriceVnd != po_line.unitPriceVnd:
            pct_diff = (
                abs(inv_line.unitPriceVnd - po_line.unitPriceVnd) / po_line.unitPriceVnd
                if po_line.unitPriceVnd > 0
                else 1.0
            )
            within_price = pct_diff <= price_tol_ratio + 1e-9
            delta_vnd = int(round((inv_line.unitPriceVnd - po_line.unitPriceVnd) * inv_line.quantity))
            discrepancies.append(
                Discrepancy(
                    code="UNIT_PRICE_MISMATCH",
                    severity="low" if within_price else "high",
                    field=f"lineItems[{inv_line.lineNo}].unitPriceVnd",
                    poValue=po_line.unitPriceVnd,
                    grnValue=grn_line.receivedQty if grn_line else None,
                    invoiceValue=inv_line.unitPriceVnd,
                    deltaVnd=delta_vnd,
                    withinTolerance=within_price,
                    messageVi=(
                        f"Dòng #{inv_line.lineNo} ({inv_line.description}): Đơn giá hóa đơn "
                        f"{inv_line.unitPriceVnd:,} VND lệch PO {po_line.unitPriceVnd:,} VND "
                        f"({pct_diff * 100:.2f}%, {'trong' if within_price else 'vượt'} dung sai {policy.priceTolerancePct}%)."
                    ),
                )
            )

    # Grand total comparison
    inv_total = _coerce_int_vnd(primary_fields.get("totalVnd")) or 0
    if inv_total == 0 and primary_lines:
        inv_sub = sum(l.lineTotalVnd for l in primary_lines)
        inv_vat = sum(l.vatAmountVnd for l in primary_lines)
        inv_total = inv_sub + inv_vat

    if inv_total > 0 and inv_total != po.totalVnd:
        delta_total = inv_total - po.totalVnd
        within_amt = abs(delta_total) <= policy.amountToleranceVnd
        discrepancies.append(
            Discrepancy(
                code="TOTAL_AMOUNT_MISMATCH",
                severity="low" if within_amt else "high",
                field="totalVnd",
                poValue=po.totalVnd,
                grnValue=None,
                invoiceValue=inv_total,
                deltaVnd=delta_total,
                withinTolerance=within_amt,
                messageVi=(
                    f"Tổng tiền hóa đơn ({inv_total:,} VND) lệch PO ({po.totalVnd:,} VND) "
                    f"chênh {delta_total:+,} VND ({'trong' if within_amt else 'vượt'} ngưỡng {policy.amountToleranceVnd:,} VND)."
                ),
            )
        )

    summary = {
        "poMatched": True,
        "poNumber": po.poNumber,
        "grnMatched": grn is not None,
        "grnNumber": grn.grnNumber if grn else None,
        "poTotalVnd": po.totalVnd,
        "invoiceSubtotalVnd": _coerce_int_vnd(primary_fields.get("subtotalVnd")) or sum(l.lineTotalVnd for l in primary_lines),
        "invoiceVatVnd": _coerce_int_vnd(primary_fields.get("vatAmountVnd")) or sum(l.vatAmountVnd for l in primary_lines),
        "invoiceTotalVnd": inv_total,
        "deltaTotalVnd": inv_total - po.totalVnd,
        "matchedLinesCount": matched_lines_count,
        "totalInvoiceLines": len(primary_lines),
        "totalPoLines": len(po.lineItems),
        "tolerancePolicyName": policy.name,
    }
    return discrepancies, summary


def _has_unreviewed_low_confidence(documents: list[ReconcileDocumentInput]) -> bool:
    review_keys = {"_reviewed", "totalVnd", "invoiceNumber", "sellerTaxCode", "sellerBankAccount", "subtotalVnd"}
    bundle_reviewed = any(
        doc.docType != "invoice_xml"
        and bool(
            {k for k, v in (doc.editedFields or {}).items() if v is not None and v != ""}.intersection(review_keys)
        )
        for doc in documents
    )
    if bundle_reviewed:
        return False
    for doc in documents:
        if doc.docType == "invoice_xml":
            continue
        low_boxes = [b for b in doc.boundingBoxes if b.needsReview or b.confidence < 0.85]
        if not low_boxes:
            continue
        edited_keys = {k for k, v in (doc.editedFields or {}).items() if v is not None and v != ""}
        for box in low_boxes:
            if box.fieldKey == "token" or box.fieldKey not in edited_keys:
                return True
    return False


def classify_bundle_outcome(
    documents: list[ReconcileDocumentInput],
    discrepancies: list[Discrepancy],
    fraud_findings: list[FraudFlag],
) -> tuple[BundleRecommendedStatus, MatchOverallStatus, SeverityLevel]:
    has_critical_fraud = any(f.severity == "critical" for f in fraud_findings)
    has_any_fraud = len(fraud_findings) > 0
    has_blocking_disc = any(not d.withinTolerance for d in discrepancies)
    has_tol_disc = any(d.withinTolerance for d in discrepancies)
    has_low_conf = _has_unreviewed_low_confidence(documents)

    if has_any_fraud:
        blocking_codes = {
            "XML_PDF_TAMPER",
            "MST_WATCHLIST_HIT",
            "BANK_ACCOUNT_CHANGED",
            "DUPLICATE_INVOICE",
            "MST_CHECKSUM_INVALID",
            "MISSING_DIGITAL_SIGNATURE",
            "VAT_FORMULA_MISMATCH",
        }
        overall: MatchOverallStatus = (
            "fraud_blocked"
            if (has_critical_fraud or any(f.code in blocking_codes for f in fraud_findings))
            else "mismatch"
        )
        risk: SeverityLevel = "critical" if has_critical_fraud else "high"
        return "fraud_flagged", overall, risk

    if has_blocking_disc:
        risk = "high" if any(d.severity in ("high", "critical") for d in discrepancies) else "medium"
        return "discrepancy", "mismatch", risk

    if has_low_conf:
        return "needs_review", ("tolerance_pass" if has_tol_disc else "matched"), "medium"

    if has_tol_disc:
        return "proposed_approval", "tolerance_pass", "low"

    return "proposed_approval", "matched", "low"
