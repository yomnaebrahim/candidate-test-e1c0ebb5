# Candidate Notes — Yomna Atta

---

## Task A: Frontend — Pending Approvals

### Pending Approvals page (`frontend/src/pages/PendingApprovals.tsx`)

A purpose-built page for admins to review and action all submitted timesheet entries across the company in one place — rather than navigating contract by contract.

- Server-side pagination and filtering via `fetchPaginatedTimesheets`. All filters (contract, freelancer, date range) are sent as query params — no client-side filtering.
- Page resets to 1 and selections clear on any filter change, so you can't end up with stale selections across pages.
- Freelancer dropdown options are derived from the contracts query — stable across pages, not from the current page's entries.
- Header badge shows the server-reported total count across all pages.
- Table footer shows `← Prev / Page N of M / Next →` with a range (e.g. "1–25 of 83") and page-level totals (hours + cost).
- Both bulk and single-row actions hit the same `POST /api/timesheets/bulk-update/` endpoint — one code path to maintain, one place to handle loading/error states.
- `BulkActionBar` appears when any entries are selected, showing count + total cost + Approve/Reject selected buttons.
- `ApprovalDialog` wraps `ConfirmDialog` with approve/reject variants. The reject confirm button stays disabled until a reason is typed.

The page was split into smaller independent components to keep it maintainable:

| Component | Purpose |
|---|---|
| `BulkActionBar` | Selection toolbar — hidden when nothing is selected |
| `EntryActionsCell` | Per-row Approve/Reject buttons, shows "Updating…" when that row is pending |
| `SelectAllCheckbox` | Checkbox with indeterminate support — owns its own `ref`/`useEffect` |
| `ApprovalDialog` | `ConfirmDialog` wrapper with approve/reject variants, owns `DialogState` type |
| `TablePaginationRow` | Shared pagination row — used by both PendingApprovals and Billing |
| `useApprovalColumns` | Hook that builds the `Column<TimesheetEntry>[]` array via `useMemo` |

### Contract Detail — inline approval (`/contracts/:id`)

Admins can approve or reject individual entries directly from the contract view without going to the pending approvals page. Useful when reviewing a single freelancer's history.

- Uses `PATCH /api/timesheets/<id>/` (single-entry) rather than the bulk endpoint — always one entry at a time here.
- The actions column is conditionally added to the columns array only when `isAdmin` is true — freelancers see the same table without it.
- `TimesheetTable` is a sub-component of `ContractDetail` — it owns its own mutation and dialog state, keeping the parent clean.
- Row fades to 50% opacity while its update is in-flight, tracked via `mutation.variables?.id`.

### Bulk Approval Endpoint (`POST /api/timesheets/bulk-update/`)

A single endpoint replaces the per-entry flow. The admin sends a list of IDs and a target status (`approved` or `rejected`); rejection requires a non-empty `rejection_reason`.

```python
TimesheetEntry.objects.filter(
    pk__in=ids,
    contract__company=request.user.company_admin.company,
    status=TimesheetEntry.Status.SUBMITTED,                
).update(status=new_status)
```

One SQL `UPDATE` — no Python loop, no per-row round-trips.

**Partial failure handling** — rather than failing everything when some IDs are invalid, the response returns both counts:

```json
{ "updated": 2, "total": 3 }
```

`updated < total` means some IDs were silently skipped — either they belong to a different company, are already approved/rejected, or don't exist. The frontend shows a partial-success warning: *"2 of 3 entries were updated — others may have already been actioned."*

An all-or-nothing approach would mean a single already-approved entry in a 50-entry selection breaks the whole batch. Silent skipping with a count delta is better UX.

### Shared components

| Component | Purpose |
|---|---|
| `DataTable` | Generic typed table. Accepts a `footer` slot. |
| `ConfirmDialog` | Modal for approve/reject confirmation. Supports green/red variants, pending state, and a disabled confirm button. |
| `ApprovalFilters` | Filter bar for the pending approvals page. Exports `EMPTY_FILTERS` for easy state resets. |
| `MultiSelectDropdown` | Controlled multi-select with a checkbox list and a summary chip. |
| `BulkActionBar` | Selection toolbar for bulk approve/reject actions. |
| `EntryActionsCell` | Per-row action buttons with a pending state. |
| `SelectAllCheckbox` | Checkbox with indeterminate support. |
| `ApprovalDialog` | `ConfirmDialog` with approve/reject variants. |
| `TablePaginationRow` | Shared `<tr>` with range text, prev/next buttons, and an optional left content slot. |
| `StatusBadge` | Colour-coded status pill used across contract and timesheet views. |

### API layer additions

- `PaginatedResponse<T>` interface in `client.ts`.
- `InvoiceListItem` type in `client.ts` — properly typed with all fields instead of the previous `[key: string]: unknown` catch-all.
- `fetchPaginatedTimesheets()` in `timesheets.ts` — always sends `?page`, activating `OptionalPageNumberPagination` on the backend.
- `fetchInvoices()` in `billing.ts` — always sends `?page`, paginated invoice list.

---

## Task B: Monthly Billing Run

### Billing models (`backend/billing/models.py`)

Three new models:

- **`BillingRun`** — records each monthly billing run: which company, which month, who triggered it, and how many invoices were created. `triggered_by` is `null=False, PROTECT` so the audit record is permanent.
- **`Invoice`** — one per freelancer per month per company. Has a `unique_together` on `(company, freelancer, month)` to prevent duplicates across runs. `email_sent_at` is the resend sentinel — `None` means not sent yet.
- **`InvoiceLine`** — a denormalized snapshot of each timesheet entry at billing time (date, hours, daily_rate, amount). History is preserved even if the source entry is later modified. Uses `on_delete=PROTECT` so billed entries can't be deleted.

Both `Invoice.month` and `BillingRun.month` have `db_index=True` — these are the primary filter fields on every query.

### Billing logic (`backend/billing/views.py` — `BillingRunView`)

- Only `APPROVED` timesheet entries for the requested month are included.
- Entries are grouped by freelancer — one invoice per freelancer.
- `Invoice.objects.get_or_create` makes runs idempotent — re-running the same month is safe.
- Everything in `transaction.atomic()`. Email tasks are dispatched via `transaction.on_commit()` so a rollback can't leave a task queued for an invoice that doesn't exist.
- Returns `201 Created` since it creates resources.
- `DAILY_HOURS = 8` is a named constant in the amount calculation — not a magic number.

### Invoice email (`backend/billing/emails.py`, `backend/billing/tasks.py`)

- `send_invoice_email(invoice_id)` sends to both the company billing address and the freelancer. Returns `True`/`False` — never raises.
- `send_invoice_email_task` is a Celery task with `bind=True, max_retries=3` and exponential backoff (60s, 120s, 180s). An idempotency guard checks `email_sent_at` before sending — prevents duplicate emails if the task is dispatched more than once.
- `retry_unsent_invoice_emails` is a Celery Beat task (daily at 07:00 UTC) that sweeps for invoices with `email_sent_at=None` and re-queues them. Capped at 500 per sweep to avoid a thundering-herd after a long SMTP outage.

### Resend email endpoint

`POST /api/invoices/<id>/resend-email/` — company admin only. Synchronous (no Celery). Returns `email_sent_at` on success, `502` on failure.

### Invoice list & detail endpoints

- `GET /api/invoices/` — admins see their company's invoices, freelancers see their own. Supports `?month=YYYY-MM` filter and `?page=` pagination.
- `GET /api/invoices/<id>/` — same scoping, returns full detail with line items.

### Billing page (`frontend/src/pages/Billing.tsx`)

- Invoice list is now paginated — `fetchInvoices` always sends `?page=`, activating `OptionalPageNumberPagination` on the backend.
- Page state resets to 1 when the month filter changes.
- Pagination footer only renders when there's more than one page.

### Invoice Detail (`frontend/src/pages/InvoiceDetail.tsx`)

Replaced raw `JSON.stringify` with a proper UI: metadata card (company, freelancer, month, total), a `DataTable` of line items, an email status indicator with a coloured dot, and a resend button that reflects the updated `email_sent_at`.

### Design decisions worth calling out

**`email_sent_at=None` as the retry sentinel** — `None` = not sent, a timestamp = sent. Keeps the model lean and gives you the send time for free.

**`transaction.on_commit` for email dispatch** — without this, a rollback could leave a Celery task queued for an invoice that doesn't exist.

**Idempotent billing runs** — `get_or_create` on `(company, freelancer, month)` means re-running the same month is always safe. Subsequent runs return `invoices_generated: 0`.

**`OptionalPageNumberPagination`** — only activates when `?page` is present. Keeps existing callers working without changes.

**`triggered_by` as `null=False, PROTECT`** — billing runs are audit records. Deleting a user should be blocked, not silently null out who triggered a run.

**`on_delete=PROTECT` on `InvoiceLine.timesheet_entry`** — billed entries should never be deleteable. This enforces it at the DB level.

---

## Things i changed along the way

### Shared permissions (`backend/core/permissions.py`)

Moved `IsCompanyAdmin` and `IsFreelancer` into `core/permissions.py` so they're available across all apps, not locked in billing.

### Disable future log submission

As contractors we were allowing future date submissions, which from a business perspective shouldn't be allowed. Disabled it on the frontend and added a backend check as well.

### Status enums (`backend/contracts/models.py`)

Converted raw string choices to `django.db.models.TextChoices` on both `Contract.Status` and `TimesheetEntry.Status`. Named constants everywhere instead of bare strings.

### `parse_month` utility (`backend/core/utils.py`)

Extracted the month-parsing logic (`"YYYY-MM"` → `datetime.date`) into `core/utils.py` so it's shared across billing views rather than duplicated or living inside one app.

### Pagination (`backend/core/pagination.py`)

`OptionalPageNumberPagination` — only activates when `?page` is present. Applied to timesheets and invoices. Configurable page size via `?page_size` (max 100).

### Backend code review fixes

A few correctness and reliability fixes made during review:

- `InvoiceLine.timesheet_entry` changed from `CASCADE` to `PROTECT` — `CASCADE` would have silently destroyed billing history when a timesheet entry was deleted.
- `db_index=True` on `Invoice.month` and `BillingRun.month` — these are filtered on every query.
- `DEFAULT_FROM_EMAIL` now comes from settings/env rather than being hardcoded.
- `RETRY_SWEEP_LIMIT = 500` added to the daily sweep task — avoids a thundering-herd after a sustained outage.
- `BillingRunView` returns `201 Created` instead of `200`.
- `InvoiceListView` now paginates.

---

## Technologies / packages added

### Celery + Redis
- Decouples email sending from the HTTP request — billing run returns immediately, SMTP failures don't fail the API call.
- Built-in retry with backoff — transient outages self-heal without manual intervention.
- Redis can serve future async needs (report generation, webhook dispatch, bulk imports).

### Docker / infrastructure

- `docker-compose.yml` — added `redis`, `celery-worker`, and `celery-beat`. All use the same backend Dockerfile, no extra setup for developers.
- `flake.nix` — added `redis` to the dev shell for `redis-cli` access.
- `backend/pyproject.toml` — added `celery[redis]>=5.3` and `weasyprint`.

### WeasyPrint

- Generates PDFs from plain HTML/CSS — the invoice template is just an HTML file, easy to read and preview in a browser.
- No external service dependency, runs in-process.

Cons:
- Requires native system libraries (`libpango`, `libharfbuzz`, `libfontconfig`) — adds ~80 MB to the Docker image.
- PDF generation is CPU-bound and synchronous — blocks the Celery worker thread for large invoices.

### Vitest + React Testing Library

- Vitest is Vite-native — zero config, shares the same transform pipeline, much faster than Jest on a Vite project.

---

## Tests

**85 backend tests · 63 frontend tests across 7 files**

### Backend

- Billing run creation, idempotency (same month, same company = no duplicate invoice)
- Amount calculation and line item snapshots
- Non-approved entries are excluded
- Permission enforcement (admin only for runs, scoped for invoice viewing)
- `transaction=True` tests for email dispatch via `on_commit`
- Email failure leaves invoice intact with `email_sent_at=None`
- Duplicate task dispatch sends email only once (idempotency guard)
- Resend endpoint (success, failure, not-found, wrong company)
- Bulk update — approve, reject, partial failure, cross-company isolation, non-submitted entries skipped, auth/permission enforcement

### Frontend

- Generic table rendering — headers, rows, empty state, footer slot, custom cell/row classes, ReactNode headers
- Multi-select dropdown — open/close, outside-click dismiss, check/uncheck options, `onChange` correctness, empty state, selected count chip
- Confirm dialog — open/closed state, pending label, disabled confirm, green/red colour variants, confirm/cancel handlers
- Pagination row — range text (mid-page, zero results, clamped last page), page counter, Prev/Next disabled states (first page, last page, fetching), click handlers, optional left content slot
- Bulk action bar — hidden when nothing selected, count and cost display, singular/plural copy, Approve/Reject handlers, disabled while pending
- Entry actions cell — normal buttons, "Updating…" replaces buttons when row is pending, handlers called with the correct entry ID, disabled while any mutation is pending
- Approval dialog — null renders nothing; approve variant title/body/singular-plural/value/confirm/cancel; reject variant title/textarea/confirm disabled when empty/enabled when filled/reason change handler

### Taskfile

`task test` now runs both backend and frontend suites in sequence via `task test:backend` and `task test:frontend` subtasks.

---

## Future improvements

### General
- Move from page-based pagination to cursor-based with infinite scrolling on the frontend.
- Add pagination to the remaining list endpoints.
- Add notifications for admins when a contractor submits an entry.
- Working hours per day should be a configurable setting on the contract (or company), not a hardcoded constant — affects cost calculations everywhere.
- **`django-filter`** — replace manual query param parsing in `TimesheetListCreateView` with a `FilterSet`. Cleaner and gets validation for free.
- **Audit log** — record every status change on `TimesheetEntry` (who, from what, to what, when) in a `TimesheetEntryHistory` table.

### Billing
- Add a company stamp and signature to the generated PDF so it's valid for bank/accounting purposes. Would need to be configured at the company level first.
- Store the generated PDF (S3 or similar) and expose it through the UI so contractors can access and download their invoices anytime.
- Add a human-readable invoice number (e.g. `INV-2026-001`) for reference in emails, exports, and accounting integrations.
- Add an invoices page for contractors so they can view their own invoice history.
- Allow billing runs for a date range, not just a single month.
- Pro-rate invoices for contracts that start or end mid-month.


## AI usage

I used Claude Code throughout the project — mostly as a pair programmer rather than a code generator. I'd describe what i wanted to do, discuss the tradeoffs, then implement it myself or iterate on what it produced.

Where it was most useful:
- Setting up Celery + Redis from scratch — wiring the worker, beat scheduler, and Docker services together correctly the first time.
- WeasyPrint integration — getting the system dependencies right in the Dockerfile.
- Writing tests — it's fast at generating test cases i'd then trim or extend.
- Talking through design decisions — `on_delete=PROTECT` vs `CASCADE`, `transaction.on_commit` for task dispatch, silent-skip vs all-or-nothing on the bulk endpoint. Useful to have something push back on the tradeoffs.
- Iterating over my draft of CANDIDATE_NOTES for any misspelling, grammer structure, and adding anything that i missed in the documentation. 
