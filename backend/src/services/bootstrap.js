import bcrypt from "bcryptjs";
import { query } from "../db.js";

export async function ensureSchemaCompatibility() {
  await query("ALTER TABLE purchase_orders DROP CONSTRAINT IF EXISTS purchase_orders_status_check");
  await query(
    `ALTER TABLE purchase_orders
     ADD CONSTRAINT purchase_orders_status_check
     CHECK (status IN ('draft', 'pending', 'partially_received', 'received', 'cancelled'))`
  );
}

export async function bootstrapAdminUser() {
  const existingUsers = await query("SELECT COUNT(*)::int AS count FROM users");
  if (existingUsers.rows[0].count > 0) {
    return;
  }

  const companyResult = await query(
    `INSERT INTO companies (name, legal_name, country_code, default_currency, default_language, industry)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [
      process.env.COMPANY_NAME || "VictoryPOS Demo Trading",
      process.env.COMPANY_LEGAL_NAME || "VictoryPOS Demo Trading LLC",
      process.env.COMPANY_COUNTRY || "AE",
      process.env.COMPANY_CURRENCY || "AED",
      process.env.COMPANY_LANGUAGE || "en",
      process.env.COMPANY_INDUSTRY || "retail",
    ]
  );

  const passwordHash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);

  const userResult = await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [
      process.env.ADMIN_NAME,
      process.env.ADMIN_EMAIL,
      passwordHash,
      process.env.ADMIN_ROLE || "owner",
    ]
  );

  await query(
    `INSERT INTO company_users (company_id, user_id, role)
     VALUES ($1, $2, $3)`,
    [companyResult.rows[0].id, userResult.rows[0].id, process.env.ADMIN_ROLE || "owner"]
  );

  const locationsResult = await query(
    `INSERT INTO locations (company_id, name, channel, city, country_code)
     VALUES ($1, 'Main Store', 'store', 'Dubai', 'AE'),
            ($1, 'Addis Outlet', 'store', 'Addis Ababa', 'ET')
     RETURNING id, name`,
    [companyResult.rows[0].id]
  );

  const mainLocation = locationsResult.rows.find((location) => location.name === "Main Store");
  const addisLocation = locationsResult.rows.find((location) => location.name === "Addis Outlet");

  const registersResult = await query(
    `INSERT INTO registers (company_id, location_id, name, code)
     VALUES ($1, $2, 'Front Counter 1', 'MAIN-REG-1'),
            ($1, $3, 'Addis Counter 1', 'ADDIS-REG-1')
     RETURNING id, code`,
    [companyResult.rows[0].id, mainLocation.id, addisLocation.id]
  );

  const mainRegister = registersResult.rows.find((register) => register.code === "MAIN-REG-1");

  await query(
    `INSERT INTO user_branches (company_id, user_id, location_id, is_primary)
     VALUES ($1, $2, $3, TRUE),
            ($1, $2, $4, FALSE)`,
    [companyResult.rows[0].id, userResult.rows[0].id, mainLocation.id, addisLocation.id]
  );

  await query(
    `INSERT INTO devices (company_id, location_id, register_id, device_uid, name, platform, app_version, last_seen_at)
     VALUES ($1, $2, $3, 'demo-browser-register', 'Demo Browser Register', 'web', '1.0.0', NOW())`,
    [companyResult.rows[0].id, mainLocation.id, mainRegister.id]
  );

  const itemsResult = await query(
    `INSERT INTO items (company_id, name, sku, gtin, category, description, price, currency, stock_quantity, reorder_level)
     VALUES
       ($1, 'Retail Starter Item', 'VPOS-RTL-001', '0123456789012', 'retail', 'Demo GS1-ready retail product', 49.00, 'AED', 40, 8),
       ($1, 'Restaurant Service Charge', 'VPOS-FNB-001', NULL, 'food', 'Demo restaurant service line', 15.00, 'AED', 999, 20),
       ($1, 'Addis Consulting Hour', 'VPOS-SVC-001', NULL, 'service', 'Demo service invoice item', 1200.00, 'ETB', 100, 10)
     RETURNING id, sku, stock_quantity, reorder_level`,
    [companyResult.rows[0].id]
  );

  for (const item of itemsResult.rows) {
    const locationId = item.sku === "VPOS-SVC-001" ? addisLocation.id : mainLocation.id;

    await query(
      `INSERT INTO item_branch_stock (company_id, location_id, item_id, quantity_on_hand, reorder_level)
       VALUES ($1, $2, $3, $4, $5)`,
      [companyResult.rows[0].id, locationId, item.id, item.stock_quantity, item.reorder_level]
    );

    await query(
      `INSERT INTO stock_ledger (company_id, location_id, item_id, movement_type, quantity_delta, balance_after, reference_type, reference_id, idempotency_key, notes, created_by)
       VALUES ($1, $2, $3, 'purchase', $4, $4, 'bootstrap', $5, $6, 'Initial demo stock', $7)`,
      [
        companyResult.rows[0].id,
        locationId,
        item.id,
        item.stock_quantity,
        item.id,
        `bootstrap-${item.id}`,
        userResult.rows[0].id,
      ]
    );
  }

  await query(
    `INSERT INTO chart_of_accounts (company_id, account_code, name, account_type)
     VALUES
       ($1, '1000', 'Cash on Hand', 'asset'),
       ($1, '1100', 'Card Clearing', 'asset'),
       ($1, '1200', 'Mobile Money Clearing', 'asset'),
       ($1, '1300', 'Inventory Asset', 'asset'),
       ($1, '2000', 'VAT Payable', 'liability'),
       ($1, '4000', 'Sales Revenue', 'revenue'),
       ($1, '5000', 'Cost of Goods Sold', 'expense')`,
    [companyResult.rows[0].id]
  );

  await query(
    `INSERT INTO customers (company_id, name, email, phone, segment)
     VALUES
       ($1, 'Walk-in Retail Customer', NULL, NULL, 'retail'),
       ($1, 'Addis Wholesale Partner', 'buyer@example.et', '+251900000000', 'wholesale')`,
    [companyResult.rows[0].id]
  );

  await query(
    `INSERT INTO tax_profiles (company_id, name, country_code, tax_type, rate, registration_number, is_default)
     VALUES
       ($1, 'UAE VAT 5%', 'AE', 'VAT', 5.0000, 'TRN-DEMO-0001', TRUE),
       ($1, 'Ethiopia VAT 15%', 'ET', 'VAT', 15.0000, 'TIN-DEMO-0001', FALSE)`,
    [companyResult.rows[0].id]
  );

  await query(
    `INSERT INTO notifications (company_id, recipient_user_id, channel, subject, body, status)
     VALUES ($1, $2, 'in_app', 'VictoryPOS setup ready', 'Your demo company has POS, branches, inventory, tax, and SaaS foundations enabled.', 'queued')`,
    [companyResult.rows[0].id, userResult.rows[0].id]
  );

  await query(
    `INSERT INTO compliance_controls (framework, control_key, title, status, evidence_hint)
     VALUES
       ('PCI DSS v4.0.1', 'REQ-3', 'Protect stored account data', 'mapped', 'Store only token references and provider identifiers; never persist PAN/CVV.'),
       ('PCI DSS v4.0.1', 'REQ-8', 'Identify users and authenticate access', 'mapped', 'JWT access, role checks, and tenant-scoped memberships.'),
       ('ISO/IEC 27001:2022', 'A.5.15', 'Access control', 'mapped', 'Company memberships, least-privilege roles, and audit events.'),
       ('ISO 20022', 'PAIN.001', 'Payment initiation readiness', 'planned', 'Payment records include ISO 20022 correlation references.'),
       ('GS1', 'GTIN', 'Product identification readiness', 'mapped', 'Items support GTIN and tenant-unique SKUs.')
     ON CONFLICT (framework, control_key) DO NOTHING`
  );

  console.log(`Bootstrap admin created: ${process.env.ADMIN_EMAIL}`);
}
