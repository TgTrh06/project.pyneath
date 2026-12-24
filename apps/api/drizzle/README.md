# Verune Database Migrations

`0001_verune_init.sql`, `0002_expenses_and_cascade_fixes.sql`, and `meta/_journal.json` define the schema for the **Verune** Multi-Tenant B2B Smart Invoice & Document Reconciliation Platform (29 PostgreSQL 17 tables):

- **Identity & Multi-Tenancy (3):** `organizations` (with `feature_flags`), `users` (`admin | accountant | vendor`, with deferred `users_vendor_fk -> vendors(id)`), `sessions`
- **Preferences & Onboarding (2):** `user_preferences`, `onboarding_state`
- **Master Data & Fraud Shield (8):** `vendors`, `vendor_bank_accounts`, `mst_watchlist`, `tolerance_policies`, `purchase_orders`, `po_line_items`, `goods_receipt_notes`, `grn_line_items`
- **Reconciliation, OCR & Triage (4):** `reconciliation_bundles`, `reconciliation_documents`, `invoice_line_items`, `match_results`
- **Smart Upload (4):** `evidence_operations`, `upload_drafts`, `upload_jobs`, `upload_objects` (all configured with `ON DELETE CASCADE` in `0002_expenses_and_cascade_fixes.sql`)
- **Expenses Core (4):** `expenses`, `expense_invoices`, `extraction_jobs`, `notifications`
- **Workflow, Audit & Evaluation (4):** `clarification_threads`, `clarification_messages`, `audit_events` (per-org `seq` + SHA-256 hash chain), `showcase_eval_sessions`

`0002_expenses_and_cascade_fixes.sql` is an idempotent patch migration that aligns `expenses` (`currency`, `due_date`, `NOT NULL` constraints) on databases that applied an earlier `0001` revision and upgrades smart-upload foreign keys to `ON DELETE CASCADE`.

Apply against PostgreSQL 17 via:

```sh
pnpm --filter @verune/api db:migrate
```
