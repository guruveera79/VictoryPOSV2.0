# VictoryPOS Database Scaling Plan

This plan targets high-volume SaaS POS workloads, including 1 million transactions per day, multi-branch tenancy, offline sync, inventory accuracy, audit compliance, and accounting integration.

## Hot Transaction Rules

POS checkout must remain atomic:

```text
BEGIN
  validate open shift
  lock item_branch_stock row
  insert invoice and receipt
  insert receipt lines
  insert payment
  update item_branch_stock
  write stock_ledger
  write cash/tax/accounting ledgers
  write audit event
COMMIT
```

The source of truth for inventory is `stock_ledger` plus `item_branch_stock`. The legacy `items.stock_quantity` is only a convenience aggregate and should not be trusted for branch availability.

## Indexing

Hot-path indexes are included in `backend/sql/schema.sql` for:

- barcode and SKU lookup
- branch receipt lookup
- register and shift receipt lookup
- receipt item lookup
- branch/item stock ledger lookup
- customer phone lookup
- audit event lookup
- sync event lookup
- approval queue lookup
- device/login event lookup

## Partitioning

Use monthly partitions for most deployments and daily partitions for very large tenants.

Recommended partitioned tables:

- `sales_receipts`
- `sales_receipt_items`
- `payments`
- `inventory_movements`
- `stock_ledger`
- `audit_events`
- `sync_events`
- `device_logs`
- `login_events`

Recommended key: `created_at`.

Example production DDL pattern:

```sql
CREATE TABLE sales_receipts_y2026m05
PARTITION OF sales_receipts
FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
```

For enterprise tenants, consider dedicated databases or tenant-specific partition groups.

## Archiving

Retention tiers:

- 0-3 months: hot primary partitions
- 3-24 months: warm read-optimized partitions
- 24+ months: archive database or object-storage exports

Archive tables exist for receipts, audit events, and sync events. Do not archive stock ledger rows without creating verified opening balance snapshots.

## Rollback and Reversal

Failed checkout rolls back the full database transaction. Refunds and voids must never delete original rows. Use reversal records:

- negative payment or refund payment
- positive stock ledger movement
- tax reversal
- accounting reversal journal
- audit event with original reference

## Offline Sync

Every offline sale must include an `idempotency_key`. Sync events track:

- device
- branch/register
- client sequence
- server sequence
- upload/download direction
- conflict status
- IP and location metadata

Server-side duplicate prevention is enforced by unique idempotency keys.

## Audit Compliance

Audit rows are append-only. They include actor, company, branch, device, IP, user agent, request ID, old/new JSON values, metadata, and hash-chain fields reserved for immutable evidence.

## Accounting Integration

The schema includes:

- `chart_of_accounts`
- `accounting_journals`
- `accounting_journal_lines`
- `tax_ledger`
- `cash_ledger`
- `customer_ledger`
- `supplier_ledger`

POS sales post a basic journal:

```text
Dr Cash/Card/Mobile Money Clearing
Cr Sales Revenue
Cr VAT Payable
```

Future enhancement: add item cost and post COGS/inventory asset entries.

## Operational Recommendations

- Use PgBouncer for connection pooling.
- Keep POS checkout on the primary database.
- Run dashboards and reports from read replicas or materialized views.
- Move long reports, notifications, and accounting exports to queue workers.
- Use point-in-time recovery and daily restore tests.
- Run tenant-isolation tests in CI before every release.
