import express from "express";
import { query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

const languages = [
  { code: "en", label: "English", direction: "ltr" },
  { code: "am", label: "Amharic", direction: "ltr" },
  { code: "ar", label: "Arabic", direction: "rtl" },
  { code: "hi", label: "Hindi", direction: "ltr" },
  { code: "ta", label: "Tamil", direction: "ltr" },
  { code: "fr", label: "French", direction: "ltr" },
];

const currencies = ["AED", "SAR", "QAR", "KWD", "BHD", "OMR", "ETB", "USD", "EUR", "INR"];
const themes = ["light", "dark", "corporate", "retail", "restaurant"];

router.use(authenticateToken);

router.get("/metadata", (_req, res) => {
  res.json({
    product: "VictoryPOS",
    markets: ["Middle East", "Ethiopia", "International SMEs"],
    languages,
    currencies,
    themes,
    modules: [
      "POS",
      "Invoices",
      "Inventory",
      "Accounting",
      "Reports",
      "CRM",
      "Payments",
      "Integrations",
    ],
    standards: ["PCI DSS v4.0.1", "ISO/IEC 27001:2022", "ISO 20022", "GS1"],
  });
});

router.get("/capabilities", (_req, res) => {
  res.json({
    groups: [
      {
        title: "Experience",
        capabilities: [
          { name: "Mobile responsive design", status: "enabled", detail: "Responsive React layouts for dashboard, POS, CRM, inventory, invoices, branches, and platform pages." },
          { name: "Multi-language support", status: "foundation", detail: "English, Amharic, Arabic, Hindi, Tamil, and French metadata with RTL readiness for Arabic." },
          { name: "Multi-currency support", status: "enabled", detail: "GCC, ETB, USD, EUR, INR, and African currency expansion fields across company, item, invoice, and receipt records." },
        ],
      },
      {
        title: "POS Operations",
        capabilities: [
          { name: "Offline and online sync", status: "foundation", detail: "Sync events and idempotency keys support offline checkout replay and conflict tracking." },
          { name: "Inventory management", status: "enabled", detail: "Items, SKU, GTIN, stock quantity, reorder levels, stock deductions, and inventory movements." },
          { name: "Barcode and QR support", status: "foundation", detail: "GS1 GTIN, SKU lookup, barcode search fields, and receipt identifiers ready for QR receipt generation." },
          { name: "Customer loyalty", status: "foundation", detail: "Loyalty account table with points balance, lifetime points, and tier per customer." },
        ],
      },
      {
        title: "Finance and Compliance",
        capabilities: [
          { name: "Tax and VAT compliance", status: "foundation", detail: "Country tax profiles for UAE VAT and Ethiopia VAT, invoice tax fields, and tax report export path." },
          { name: "Accounting integration", status: "foundation", detail: "Accounting export records for sales journal, tax report, inventory valuation, and customer ledger." },
          { name: "REST APIs", status: "enabled", detail: "Auth, companies, branches, POS, inventory, invoices, customers, users, platform, and integrations endpoints." },
          { name: "Audit logs", status: "enabled", detail: "Audit event table with action, entity, actor, tenant, metadata, and timestamp." },
        ],
      },
      {
        title: "Workflow and Messaging",
        capabilities: [
          { name: "Maker-checker approval", status: "foundation", detail: "Approval request table supports pending, approved, rejected, and cancelled workflow states." },
          { name: "Notification engine", status: "foundation", detail: "Notification queue table supports in-app, email, SMS, WhatsApp, and webhook channels." },
          { name: "SMS and WhatsApp integration", status: "foundation", detail: "Notification channels and integration catalog ready for provider adapters." },
        ],
      },
      {
        title: "Market Expansion",
        capabilities: [
          { name: "Ethiopian market support", status: "foundation", detail: "ETB, Amharic, Ethiopia VAT profile, mobile money readiness, and offline-first operating model." },
          { name: "UAE and African market expansion", status: "foundation", detail: "UAE VAT, GCC currencies, African country/branch setup, reseller and white-label architecture path." },
          { name: "AI analytics dashboard", status: "planned", detail: "Dashboard foundation exists; next step is forecasting, anomaly detection, and natural-language insights." },
        ],
      },
    ],
  });
});

router.get("/dashboard", async (req, res) => {
  const companyId = req.user.companyId;
  const branchId = req.user.branchId;
  const scopedRoles = ["cashier", "manager", "support"];
  const shouldScopeBranch = branchId && scopedRoles.includes(req.user.role);
  const [invoiceStats, itemStats, customerStats, paymentStats, controls] = await Promise.all([
    shouldScopeBranch
      ? query(
          `SELECT COUNT(*)::int AS invoice_count,
                  COALESCE(SUM(sr.total_amount), 0)::numeric AS revenue,
                  COALESCE(SUM(sr.tax_amount), 0)::numeric AS tax_collected
           FROM sales_receipts sr
           WHERE sr.company_id = $1 AND sr.location_id = $2`,
          [companyId, branchId]
        )
      : query(
          `SELECT COUNT(*)::int AS invoice_count,
                  COALESCE(SUM(total_amount), 0)::numeric AS revenue,
                  COALESCE(SUM(tax_amount), 0)::numeric AS tax_collected
           FROM invoices
           WHERE company_id = $1`,
          [companyId]
        ),
    query(
      `SELECT COUNT(*)::int AS item_count,
              COUNT(*) FILTER (WHERE stock_quantity <= reorder_level)::int AS low_stock
       FROM items
       WHERE company_id = $1`,
      [companyId]
    ),
    query("SELECT COUNT(*)::int AS customer_count FROM customers WHERE company_id = $1", [
      companyId,
    ]),
    query(
      `SELECT COUNT(*)::int AS payment_count,
              COALESCE(SUM(amount), 0)::numeric AS payment_volume
       FROM payments
       WHERE company_id = $1`,
      [companyId]
    ),
    query(
      `SELECT framework, control_key, title, status, evidence_hint
       FROM compliance_controls
       ORDER BY framework, control_key`
    ),
  ]);

  res.json({
    scope: {
      companyId,
      branchId: shouldScopeBranch ? branchId : null,
      branchName: shouldScopeBranch ? req.user.branchName : null,
      role: req.user.role,
    },
    invoices: invoiceStats.rows[0],
    inventory: itemStats.rows[0],
    customers: customerStats.rows[0],
    payments: paymentStats.rows[0],
    compliance: controls.rows,
  });
});

router.get("/integrations", async (req, res) => {
  const configured = await query(
    `SELECT provider, category, status, last_sync_at
     FROM integrations
     WHERE company_id = $1
     ORDER BY provider`,
    [req.user.companyId]
  );

  res.json({
    configured: configured.rows,
    catalog: [
      { provider: "Stripe", category: "payments", readiness: "PCI tokenization" },
      { provider: "Network International", category: "payments", readiness: "Middle East acquiring" },
      { provider: "Telebirr", category: "mobile_money", readiness: "Ethiopia mobile payments" },
      { provider: "Xero", category: "accounting", readiness: "journal export" },
      { provider: "WhatsApp Business", category: "crm", readiness: "invoice and receipt messaging" },
    ],
  });
});

export default router;
