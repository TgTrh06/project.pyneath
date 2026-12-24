# Verune Database Migrations

`0001_verune_init.sql`, `0002_expenses_and_cascade_fixes.sql`, `0003_single_enterprise_cleanup.sql`, and `meta/_journal.json` define the PostgreSQL 17 schema for **Verune** (11 core tables):

- **Identity & Enterprise Access (3):** `organizations`, `users` (`admin | accountant | vendor`, with deferred `users_vendor_fk -> vendors(id)`), `sessions`
- **Preferences (1):** `user_preferences`
- **Vendors & Fraud Shield Watchlist (2):** `vendors`, `mst_watchlist`
- **Expenses, Invoice OCR & Notifications (4):** `expenses`, `expense_invoices`, `extraction_jobs`, `notifications`
- **Tamper-Evident Audit Log (1):** `audit_events` (per-org `seq` + SHA-256 hash chain)

Apply against PostgreSQL 17 via:

```sh
pnpm --filter @verune/api db:migrate
```
