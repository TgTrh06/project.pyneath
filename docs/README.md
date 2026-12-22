# Danh mục Tài liệu Kỹ thuật Pyneath

Bộ tài liệu chính thức của nền tảng **Pyneath — Đối chiếu Hóa đơn & Chứng từ B2B Thông minh**, viết bằng tiếng Việt phục vụ đội ngũ phát triển, kiểm toán bảo mật, vận hành DevOps và đánh giá sản phẩm.

| Tài liệu | Nội dung chính | Đối tượng |
|---|---|---|
| [01 — Kiến trúc Monorepo, OCR Hỗn hợp & Lõi Đối chiếu 3 Chiều](01-architecture-and-ocr.md) | Kiến trúc 4 tầng, quy tắc ranh giới module, trình phân tích XML NĐ123/TT78 (`<DSCKS>`), trích xuất PDF/Scan với `PyMuPDF` + `pdfplumber` + `Tesseract vie+eng`, chuỗi Vision-LLM dự phòng, đồ thị LangGraph & thuật toán 3-Way Match / Fraud Shield | Kỹ sư Backend, AI/OCR, Reviewer |
| [02 — Đa khách thuê, RBAC Maker–Checker, S3 & Nhật ký Băm SHA-256](02-rbac-audit-and-security.md) | Cô lập Multi-Tenant (`organizationId`, `vendorId`), phân quyền `vendor` / `accountant` / `admin`, lưu trữ S3 & giải nén ZIP an toàn, cơ chế phiên Cookie/CSRF/Bearer và chuỗi băm `audit_events` chống giả mạo | Kỹ sư Bảo mật, Kiểm toán nội bộ, Backend |
| [03 — CI/CD, Vận hành Docker, Railway & Vercel](03-cicd-and-operations.md) | Quy trình 5 cổng trên GitHub Actions (`ci.yml`), triển khai tự động (`cd.yml`), cấu hình `docker-compose.yml` (PG17 + MinIO), cấp phát Railway Storage Bucket, reset/migrate DB, cấu hình Vercel & giám sát chỉ số | DevOps, SRE, Quản trị hệ thống |
| [04 — Hướng dẫn Trải nghiệm `/#demo` & 6 Kịch bản Mẫu](04-demo-guide.md) | Quy tắc tách biệt `/#demo`, khởi tạo Tổ chức Đánh giá Cô lập 3 vai trò, chi tiết 6 bộ chứng từ mẫu (`S1_CLEAN_MATCH` .. `S6_SEMANTIC_BUNDLED_ZIP`) và kịch bản kiểm thử liên vai trò từ đầu đến cuối | Product Owner, Kế toán trưởng, QA, Khách hàng đánh giá |

## Tài liệu tham khảo nhanh trong mã nguồn

- Hợp đồng dữ liệu dùng chung (Zod v4): [`packages/contracts/src/`](../packages/contracts/src/)
- Lược đồ & Migration nền tảng PostgreSQL 17: [`apps/api/drizzle/README.md`](../apps/api/drizzle/README.md)
- Dịch vụ OCR & LangGraph Python: [`services/agent-service/app/reconciliation/`](../services/agent-service/app/reconciliation/)
- Quy trình CI/CD GitHub Actions: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) và [`.github/workflows/cd.yml`](../.github/workflows/cd.yml)
