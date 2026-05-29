# VictoryPOS Architecture

VictoryPOS is an international SaaS business platform for SMEs in the Middle East, Ethiopia, and adjacent markets. It combines POS, billing, invoicing, inventory, CRM, reporting, accounting handoff, and payment workflows in one tenant-aware browser application.

## Product Modules

- POS: cashier-friendly sales flow, stock deduction, receipt/invoice creation, multi-method payment capture.
- Branch registers: branch/location setup, active registers, cashier shifts, opening float, and shift close reconciliation.
- Invoices: draft, issued, paid, and void states with tax and multi-currency fields.
- Inventory: tenant-unique SKU, GS1 GTIN readiness, categories, reorder levels, and stock controls.
- CRM: customer profiles, segments, contact details, and balance ledger foundation.
- Accounting: invoice totals, tax amount, payment records, and future journal export boundaries.
- Reporting: dashboard KPIs for revenue, tax, invoices, low stock, customers, and payment volume.
- Payments: cash, card, wallet, bank transfer, and mobile money records with ISO 20022 correlation references.
- Integrations: catalog-ready connectors for PSPs, mobile money, accounting, and customer messaging.
- Offline sync: idempotency keys for POS checkout and sync-event tracking for device upload/download flows.
- Loyalty: customer loyalty account foundation with points, lifetime points, and tier.
- Maker-checker: approval request workflow for sensitive changes such as refunds, discounts, stock changes, or payout actions.
- Notifications: in-app, email, SMS, WhatsApp, and webhook queue model.
- Accounting exports: sales journal, tax report, inventory valuation, and customer ledger export model.

## POS Transaction Flow

1. Cashier opens a shift for a branch register.
2. POS screen loads branch registers, product catalog, active shift, and recent receipts.
3. Checkout validates the open shift, locks item rows, creates a paid invoice, writes receipt lines, deducts stock, records inventory movements, captures a payment record, and writes an audit event.
4. Idempotency keys prevent duplicate sales when offline or unstable-network clients retry checkout.
5. Cashier closes the shift with counted cash; the backend calculates expected cash from opening float plus cash receipts.

## SaaS Tenancy

The backend uses company-scoped tables and JWT claims containing `companyId`. Operational APIs filter by `company_id`, while users are connected to tenants through `company_users`. This supports future multi-company account switching without changing the main data model.

Branch-scoped access is modeled with `user_branches`. Login sessions include the active company and primary branch, so a cashier or branch manager can see a branch-specific dashboard while owners and admins retain company-wide visibility.

## Localization

The platform metadata API advertises English, Amharic, Arabic, Hindi, Tamil, and French. Currency coverage includes Gulf currencies, ETB, USD, EUR, and INR. The UI includes language, currency, and theme selectors so tenant preferences can later be persisted at user or company level.

## Standards Readiness

- PCI DSS v4.0.1: card data is represented by token references only; PAN and CVV must remain in a certified payment provider vault.
- ISO/IEC 27001:2022: access control, audit event capture, tenant boundaries, and compliance evidence hints are modeled.
- ISO 20022: payment records include a correlation reference for future payment initiation and reconciliation messages.
- GS1: products include GTIN and tenant-unique SKU fields for barcode and product identification workflows.

## Deployment

The repository keeps a simple cloud-ready shape: React/Vite frontend, Express API, PostgreSQL, Dockerfiles, and compose orchestration. Production deployment should place TLS termination, WAF/rate limiting, managed PostgreSQL, secrets management, backups, and centralized logging outside the app containers.

## Cloud SaaS Reference Architecture

```text
Tenant browser / PWA / mobile app
        |
CDN + TLS + WAF
        |
API Gateway / Load Balancer
        |
React frontend + Express API services
        |
PostgreSQL  Redis  Queue  Object Storage  Analytics Store
        |
Monitoring  Audit Logs  Backups  Secret Manager  CI/CD
```

Recommended production posture:

- Dev, staging, and production environments with separate databases and secrets.
- Shared-database tenancy for standard SaaS plans, with tenant-scoped rows and automated tenant isolation tests.
- Optional dedicated database or dedicated environment for enterprise customers.
- Managed PostgreSQL with automated backups, point-in-time recovery, and read replicas when reporting grows.
- Redis for cache, rate limiting, sessions, and offline sync coordination.
- Queue workers for notifications, webhooks, report generation, and sync retries.
- Centralized logs, metrics, traces, and immutable audit-event retention.
- Regional deployment options for UAE/GCC, Ethiopia, and Africa expansion.
