# 01. Kiến trúc hệ thống Verune (2 lớp mô-đun)

## 1. Tổng quan kiến trúc

Verune giải quyết bài toán cốt lõi **Quản lý chi phí vendor & trích xuất hóa đơn tự động (Vendor Invoice OCR)** đồng thời giữ khả năng mở rộng lên **đối chiếu 3 chiều PO/GRN, phát hiện gian lận thanh toán AI và kiểm toán chuỗi băm SHA-256** thông qua ranh giới mô-đun nghiêm ngặt.

```text
React 19 Web (apps/web)
  │  Cookie HttpOnly + CSRF + SSE
  ▼
NestJS 11 Core API (apps/api) ──► OpenAPI 3.1 (/api/docs, /api/docs-json)
  ├── Lõi OJT (modules/expenses)
  │     ├── Storage: Presigned PUT MinIO/S3 (fallback multipart API)
  │     ├── Queue: Redis RESP LPUSH/RPOP (fallback in-process async, retry 3x backoff)
  │     ├── Notifications: PostgreSQL + SSE realtime + Mailer (Resend / SendGrid / SMTP Mailpit)
  │     └── Optional Hooks (cổng Adapter nhẹ theo FeatureFlags):
  │           ├── fraudShield ────► quét 7 luật gian lận ngay trên expense_invoices
  │           └── auditHashChain ─► ghi chuỗi băm SHA-256 cho thao tác Expense
  ├── Lớp Nâng cao (modules/reconciliation) — ẩn/hiện theo threeWayAdvanced & demoShowcase
  └── Identity & Preferences (modules/identity, modules/preferences)
  │
  ▼  Internal HTTP + X-Agent-Internal-Secret
Python FastAPI Agent (services/agent)
  ├── XML NĐ123/TT78 parser (xml_parser.py) — chính xác 100%, kiểm tra <DSCKS>
  ├── PDF Vector / Scanned OCR + Vision-LLM (document_extractor.py) — đủ 8 trường OJT
  ├── Expense Matcher (POST /internal/v1/expenses/match) — dung sai ±2% / ±50.000đ
  └── LangGraph 3-Way & Fraud Shield Engine (graph.py)
```

## 2. Nguyên tắc tách rời Lõi OJT & Lớp Nâng cao

1. **Độc lập dữ liệu**: 4 bảng lõi (`expenses`, `expense_invoices`, `extraction_jobs`, `notifications`) tách biệt hoàn toàn khỏi `reconciliation_bundles`, `purchase_orders`, `goods_receipt_notes`. Khi `VERUNE_FEATURES=core`, hệ thống vẫn vận hành 100% quy trình tạo chi phí → tải hóa đơn → trích xuất bất đồng bộ → đối chiếu → sửa/trình/duyệt/từ chối → thông báo.
2. **Kiểm soát biên mô-đun tự động (`check-boundaries.cjs`)**:
   - `platform/` không import business module.
   - `domain/` và `application/` độc lập khỏi NestJS/Express/Drizzle.
   - Truy cập chéo module bắt buộc đi qua `public-api.ts`; tham chiếu FK schema được kê khai tại `apps/api/scripts/schema-access.json` và sắp xếp theo bảng chữ cái.
   - Không ghi chéo bảng của module khác (cập nhật `organizations.feature_flags` đi qua `OrganizationSetupAccess` của `identity`).
3. **Khả năng chịu lỗi cục bộ & Cloud**:
   - Thiếu `S3_ENDPOINT` → tự động chuyển `multipart_fallback` lưu cục bộ `LOCAL_STORAGE_DIR`.
   - Thiếu `REDIS_URL` → tự động fallback sang hàng đợi async trong tiến trình, vẫn đảm bảo trả `HTTP 202` và retry 3 lần.
   - Gửi email theo thứ tự ưu tiên: `Resend HTTP` → `SendGrid HTTP` → `SMTP (Mailpit local)` → `skipped`.
