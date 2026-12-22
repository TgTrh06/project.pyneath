# Pyneath Foundation Database Migration

`0001_pyneath_reconciliation.sql` and `meta/` define the single clean foundation schema for the **Pyneath** Multi-Tenant B2B Smart Invoice & Document Reconciliation Platform (20 PostgreSQL 17 tables):

- **Identity & Multi-Tenancy:** `organizations`, `users` (`admin | accountant | vendor`, with deferred `users_vendor_fk -> vendors(id)`), `sessions`
- **Preferences:** `user_preferences`
- **Master Data & Fraud Shield:** `vendors`, `vendor_bank_accounts`, `mst_watchlist`, `tolerance_policies`, `purchase_orders`, `po_line_items`, `goods_receipt_notes`, `grn_line_items`
- **Reconciliation, OCR & Triage:** `reconciliation_bundles` (with `v1 -> v2` lineage + root duplicate partial unique index), `reconciliation_documents`, `invoice_line_items`, `match_results`
- **Workflow, Audit & Evaluation:** `clarification_threads`, `clarification_messages`, `audit_events` (per-org `seq` + SHA-256 hash chain), `showcase_eval_sessions`

Apply against a clean or freshly reset PostgreSQL 17 database via:

```sh
pnpm --filter @pyneath/api db:migrate
```
