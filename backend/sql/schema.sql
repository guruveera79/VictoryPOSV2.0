CREATE TABLE IF NOT EXISTS companies (
    id SERIAL PRIMARY KEY,
    name VARCHAR(160) NOT NULL,
    legal_name VARCHAR(200),
    country_code CHAR(2) NOT NULL DEFAULT 'AE',
    default_currency CHAR(3) NOT NULL DEFAULT 'AED',
    default_language VARCHAR(12) NOT NULL DEFAULT 'en',
    tax_registration_number VARCHAR(80),
    industry VARCHAR(60) NOT NULL DEFAULT 'retail',
    subscription_plan VARCHAR(40) NOT NULL DEFAULT 'growth',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'manager', 'cashier', 'accountant', 'support')),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS company_users (
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'admin', 'manager', 'cashier', 'accountant', 'support')),
    PRIMARY KEY (company_id, user_id)
);

CREATE TABLE IF NOT EXISTS locations (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    channel VARCHAR(40) NOT NULL DEFAULT 'store',
    city VARCHAR(120),
    country_code CHAR(2) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_branches (
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    is_primary BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (company_id, user_id, location_id)
);

CREATE TABLE IF NOT EXISTS registers (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    code VARCHAR(40) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, code)
);

CREATE TABLE IF NOT EXISTS devices (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    register_id INTEGER REFERENCES registers(id) ON DELETE SET NULL,
    device_uid VARCHAR(160) NOT NULL,
    name VARCHAR(120) NOT NULL,
    platform VARCHAR(60),
    app_version VARCHAR(60),
    status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked', 'retired')),
    last_seen_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, device_uid)
);

CREATE TABLE IF NOT EXISTS cashier_shifts (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    register_id INTEGER NOT NULL REFERENCES registers(id) ON DELETE CASCADE,
    opened_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    opening_float NUMERIC(12, 2) NOT NULL DEFAULT 0,
    closing_cash NUMERIC(12, 2),
    expected_cash NUMERIC(12, 2),
    notes TEXT,
    opened_at TIMESTAMP NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS items (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    item_code VARCHAR(80),
    name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    barcode VARCHAR(80),
    gtin VARCHAR(14),
    category VARCHAR(80) NOT NULL DEFAULT 'general',
    brand VARCHAR(100),
    unit VARCHAR(40) NOT NULL DEFAULT 'pcs',
    description TEXT,
    purchase_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    wholesale_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL DEFAULT 'AED',
    tax_rate NUMERIC(7, 4) NOT NULL DEFAULT 0,
    discount_allowed BOOLEAN NOT NULL DEFAULT TRUE,
    stock_quantity INTEGER NOT NULL DEFAULT 0,
    reorder_level INTEGER NOT NULL DEFAULT 5,
    opening_stock INTEGER NOT NULL DEFAULT 0,
    batch_number VARCHAR(80),
    expiry_date DATE,
    default_supplier_id BIGINT,
    image_url TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_ip INET,
    updated_ip INET,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, sku)
);

CREATE TABLE IF NOT EXISTS item_branch_stock (
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
    quantity_on_hand INTEGER NOT NULL DEFAULT 0,
    quantity_reserved INTEGER NOT NULL DEFAULT 0,
    reorder_level INTEGER NOT NULL DEFAULT 5,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    PRIMARY KEY (company_id, location_id, item_id),
    CHECK (quantity_on_hand >= 0),
    CHECK (quantity_reserved >= 0)
);

CREATE TABLE IF NOT EXISTS inventory_movements (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    movement_type VARCHAR(40) NOT NULL CHECK (movement_type IN ('sale', 'return', 'adjustment', 'transfer_in', 'transfer_out', 'purchase')),
    quantity_delta INTEGER NOT NULL,
    reference_type VARCHAR(60),
    reference_id BIGINT,
    notes TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS stock_ledger (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    movement_type VARCHAR(40) NOT NULL CHECK (movement_type IN ('sale', 'return', 'adjustment', 'transfer_in', 'transfer_out', 'purchase', 'reservation', 'release')),
    quantity_delta INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,
    reference_type VARCHAR(60) NOT NULL,
    reference_id BIGINT,
    idempotency_key VARCHAR(160),
    notes TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, idempotency_key, item_id)
);

CREATE TABLE IF NOT EXISTS customers (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    customer_code VARCHAR(80),
    name VARCHAR(150) NOT NULL,
    email VARCHAR(150),
    phone VARCHAR(40),
    segment VARCHAR(80) NOT NULL DEFAULT 'retail',
    customer_type VARCHAR(30) NOT NULL DEFAULT 'Retail' CHECK (customer_type IN ('Retail', 'Wholesale', 'Credit')),
    tax_registration_number VARCHAR(80),
    address TEXT,
    city VARCHAR(120),
    country VARCHAR(80),
    credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
    opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
    balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
    loyalty_points INTEGER NOT NULL DEFAULT 0,
    discount_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_ip INET,
    updated_ip INET,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS invoices (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    invoice_number VARCHAR(50) NOT NULL,
    customer_name VARCHAR(150) NOT NULL,
    customer_email VARCHAR(150),
    status VARCHAR(20) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'paid', 'void')),
    currency CHAR(3) NOT NULL DEFAULT 'AED',
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, invoice_number)
);

CREATE TABLE IF NOT EXISTS invoice_items (
    id BIGSERIAL PRIMARY KEY,
    invoice_id INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE TABLE IF NOT EXISTS payments (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
    provider VARCHAR(60) NOT NULL,
    method VARCHAR(40) NOT NULL CHECK (method IN ('cash', 'card', 'wallet', 'bank_transfer', 'mobile_money')),
    status VARCHAR(30) NOT NULL DEFAULT 'authorized',
    amount NUMERIC(12, 2) NOT NULL CHECK (amount >= 0),
    currency CHAR(3) NOT NULL,
    iso20022_reference VARCHAR(120),
    card_token_reference VARCHAR(120),
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sales_receipts (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    register_id INTEGER NOT NULL REFERENCES registers(id) ON DELETE CASCADE,
    device_id BIGINT REFERENCES devices(id) ON DELETE SET NULL,
    shift_id INTEGER REFERENCES cashier_shifts(id) ON DELETE SET NULL,
    invoice_id INTEGER REFERENCES invoices(id) ON DELETE SET NULL,
    receipt_number VARCHAR(60) NOT NULL,
    idempotency_key VARCHAR(120) NOT NULL,
    customer_name VARCHAR(150),
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL,
    payment_method VARCHAR(40) NOT NULL CHECK (payment_method IN ('cash', 'card', 'wallet', 'bank_transfer', 'mobile_money')),
    status VARCHAR(30) NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'voided', 'refunded')),
    offline_created_at TIMESTAMP,
    ip_address INET,
    user_agent TEXT,
    geo_country VARCHAR(80),
    geo_city VARCHAR(120),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, receipt_number),
    UNIQUE (company_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS sales_receipt_items (
    id BIGSERIAL PRIMARY KEY,
    receipt_id BIGINT NOT NULL REFERENCES sales_receipts(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    line_total NUMERIC(12, 2) NOT NULL CHECK (line_total >= 0)
);

CREATE INDEX IF NOT EXISTS idx_items_company_barcode ON items(company_id, sku, gtin);
CREATE INDEX IF NOT EXISTS idx_items_sku_lookup ON items(company_id, sku);
CREATE INDEX IF NOT EXISTS idx_items_gtin_lookup ON items(company_id, gtin) WHERE gtin IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_items_item_code_unique ON items(company_id, item_code) WHERE item_code IS NOT NULL AND is_deleted = FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_items_barcode_unique ON items(company_id, barcode) WHERE barcode IS NOT NULL AND barcode <> '' AND is_deleted = FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_shift_per_register
    ON cashier_shifts(company_id, register_id)
    WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_receipts_company_created ON sales_receipts(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_branch_date ON sales_receipts(company_id, location_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_receipts_register_shift ON sales_receipts(company_id, register_id, shift_id);
CREATE INDEX IF NOT EXISTS idx_receipt_items_receipt ON sales_receipt_items(receipt_id);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_company_item ON inventory_movements(company_id, item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_item_branch_date ON stock_ledger(company_id, location_id, item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_low_branch ON item_branch_stock(company_id, location_id, item_id) WHERE quantity_on_hand <= reorder_level;
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(company_id, phone);
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_code_unique ON customers(company_id, customer_code) WHERE customer_code IS NOT NULL AND is_deleted = FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_phone_unique ON customers(company_id, phone) WHERE phone IS NOT NULL AND phone <> '' AND is_deleted = FALSE;

CREATE TABLE IF NOT EXISTS audit_events (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(120) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id VARCHAR(80),
    old_values JSONB,
    new_values JSONB,
    metadata JSONB NOT NULL DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    device_id BIGINT REFERENCES devices(id) ON DELETE SET NULL,
    request_id VARCHAR(120),
    hash_previous TEXT,
    hash_current TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_company_date ON audit_events(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_events(company_id, entity_type, entity_id);

CREATE TABLE IF NOT EXISTS integrations (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    provider VARCHAR(80) NOT NULL,
    category VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'available',
    last_sync_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tax_profiles (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    country_code CHAR(2) NOT NULL,
    tax_type VARCHAR(40) NOT NULL DEFAULT 'VAT',
    rate NUMERIC(7, 4) NOT NULL DEFAULT 0,
    registration_number VARCHAR(80),
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS loyalty_accounts (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    customer_id INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    points_balance INTEGER NOT NULL DEFAULT 0,
    lifetime_points INTEGER NOT NULL DEFAULT 0,
    tier VARCHAR(40) NOT NULL DEFAULT 'standard',
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, customer_id)
);

CREATE TABLE IF NOT EXISTS approval_requests (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    requested_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    request_type VARCHAR(80) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id VARCHAR(80),
    risk_level VARCHAR(30) NOT NULL DEFAULT 'medium' CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
    required_role VARCHAR(40),
    approval_policy_id INTEGER,
    reason TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
    payload JSONB NOT NULL DEFAULT '{}',
    decision_comment TEXT,
    expires_at TIMESTAMP,
    reviewed_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approvals_pending ON approval_requests(company_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    recipient_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    channel VARCHAR(40) NOT NULL CHECK (channel IN ('in_app', 'email', 'sms', 'whatsapp', 'webhook')),
    subject VARCHAR(160) NOT NULL,
    body TEXT NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed', 'read')),
    provider_reference VARCHAR(120),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS accounting_exports (
    id SERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    provider VARCHAR(80) NOT NULL,
    export_type VARCHAR(60) NOT NULL CHECK (export_type IN ('sales_journal', 'tax_report', 'inventory_valuation', 'customer_ledger')),
    status VARCHAR(30) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'exported', 'failed')),
    period_start DATE,
    period_end DATE,
    file_url TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS chart_of_accounts (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    account_code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    account_type VARCHAR(40) NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, account_code)
);

CREATE TABLE IF NOT EXISTS accounting_journals (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    journal_number VARCHAR(80) NOT NULL,
    source_type VARCHAR(80) NOT NULL,
    source_id BIGINT,
    status VARCHAR(30) NOT NULL DEFAULT 'posted' CHECK (status IN ('draft', 'posted', 'reversed')),
    currency CHAR(3) NOT NULL,
    posted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    posted_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, journal_number)
);

CREATE TABLE IF NOT EXISTS accounting_journal_lines (
    id BIGSERIAL PRIMARY KEY,
    journal_id BIGINT NOT NULL REFERENCES accounting_journals(id) ON DELETE CASCADE,
    account_id BIGINT REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    description TEXT,
    debit NUMERIC(14, 2) NOT NULL DEFAULT 0,
    credit NUMERIC(14, 2) NOT NULL DEFAULT 0,
    CHECK (debit >= 0),
    CHECK (credit >= 0),
    CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);

CREATE TABLE IF NOT EXISTS tax_ledger (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    tax_profile_id INTEGER REFERENCES tax_profiles(id) ON DELETE SET NULL,
    reference_type VARCHAR(60) NOT NULL,
    reference_id BIGINT,
    taxable_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    currency CHAR(3) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cash_ledger (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    register_id INTEGER REFERENCES registers(id) ON DELETE SET NULL,
    shift_id INTEGER REFERENCES cashier_shifts(id) ON DELETE SET NULL,
    movement_type VARCHAR(40) NOT NULL CHECK (movement_type IN ('opening_float', 'sale', 'refund', 'cash_in', 'cash_out', 'closing_count')),
    amount NUMERIC(14, 2) NOT NULL,
    currency CHAR(3) NOT NULL,
    reference_type VARCHAR(60),
    reference_id BIGINT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS customer_ledger (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    customer_id INTEGER REFERENCES customers(id) ON DELETE SET NULL,
    movement_type VARCHAR(40) NOT NULL CHECK (movement_type IN ('invoice', 'payment', 'refund', 'credit_note', 'adjustment')),
    amount NUMERIC(14, 2) NOT NULL,
    currency CHAR(3) NOT NULL,
    reference_type VARCHAR(60),
    reference_id BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS supplier_ledger (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    supplier_name VARCHAR(160),
    movement_type VARCHAR(40) NOT NULL CHECK (movement_type IN ('purchase', 'payment', 'refund', 'adjustment')),
    amount NUMERIC(14, 2) NOT NULL,
    currency CHAR(3) NOT NULL,
    reference_type VARCHAR(60),
    reference_id BIGINT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounting_journals_company_date ON accounting_journals(company_id, posted_at DESC);
CREATE INDEX IF NOT EXISTS idx_tax_ledger_company_date ON tax_ledger(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cash_ledger_shift ON cash_ledger(company_id, location_id, register_id, shift_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_customer_ledger_customer_date ON customer_ledger(company_id, customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS suppliers (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    supplier_code VARCHAR(80),
    name VARCHAR(180) NOT NULL,
    contact_person VARCHAR(150),
    email VARCHAR(150),
    phone VARCHAR(40),
    tax_registration_number VARCHAR(80),
    address TEXT,
    city VARCHAR(120),
    country VARCHAR(80),
    credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
    payment_terms VARCHAR(120),
    opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
    current_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
    bank_name VARCHAR(160),
    bank_account_number VARCHAR(120),
    status VARCHAR(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_ip INET,
    updated_ip INET,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, name)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_code_unique ON suppliers(company_id, supplier_code) WHERE supplier_code IS NOT NULL AND is_deleted = FALSE;

CREATE TABLE IF NOT EXISTS purchase_requests (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    request_number VARCHAR(80) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'converted', 'cancelled')),
    reason TEXT,
    requested_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    approved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    approved_at TIMESTAMP,
    UNIQUE (company_id, request_number)
);

CREATE TABLE IF NOT EXISTS purchase_request_items (
    id BIGSERIAL PRIMARY KEY,
    purchase_request_id BIGINT NOT NULL REFERENCES purchase_requests(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    estimated_unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    supplier_id BIGINT REFERENCES suppliers(id) ON DELETE SET NULL,
    purchase_request_id BIGINT REFERENCES purchase_requests(id) ON DELETE SET NULL,
    order_number VARCHAR(80) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending', 'partially_received', 'received', 'cancelled')),
    currency CHAR(3) NOT NULL DEFAULT 'AED',
    subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    ordered_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, order_number)
);

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id BIGSERIAL PRIMARY KEY,
    purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    quantity_ordered INTEGER NOT NULL CHECK (quantity_ordered > 0),
    quantity_received INTEGER NOT NULL DEFAULT 0 CHECK (quantity_received >= 0),
    unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    line_total NUMERIC(14, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS goods_receipts (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    purchase_order_id BIGINT REFERENCES purchase_orders(id) ON DELETE SET NULL,
    grn_number VARCHAR(80) NOT NULL,
    supplier_reference VARCHAR(120),
    status VARCHAR(30) NOT NULL DEFAULT 'posted' CHECK (status IN ('draft', 'posted', 'cancelled')),
    received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, grn_number)
);

CREATE TABLE IF NOT EXISTS goods_receipt_items (
    id BIGSERIAL PRIMARY KEY,
    goods_receipt_id BIGINT NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    quantity_received INTEGER NOT NULL CHECK (quantity_received > 0),
    unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS stock_transfers (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    from_location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    to_location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    transfer_number VARCHAR(80) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'posted' CHECK (status IN ('draft', 'posted', 'cancelled')),
    notes TEXT,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, transfer_number),
    CHECK (from_location_id <> to_location_id)
);

CREATE TABLE IF NOT EXISTS stock_transfer_items (
    id BIGSERIAL PRIMARY KEY,
    stock_transfer_id BIGINT NOT NULL REFERENCES stock_transfers(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS stock_adjustments (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
    adjustment_number VARCHAR(80) NOT NULL,
    reason VARCHAR(160) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'posted' CHECK (status IN ('draft', 'posted', 'cancelled')),
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    UNIQUE (company_id, adjustment_number)
);

CREATE TABLE IF NOT EXISTS stock_adjustment_items (
    id BIGSERIAL PRIMARY KEY,
    stock_adjustment_id BIGINT NOT NULL REFERENCES stock_adjustments(id) ON DELETE CASCADE,
    item_id INTEGER REFERENCES items(id) ON DELETE SET NULL,
    item_name VARCHAR(150) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0)
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_pending ON purchase_orders(company_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_purchase_requests_status ON purchase_requests(company_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_goods_receipts_po ON goods_receipts(company_id, purchase_order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_transfers_company_date ON stock_transfers(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_stock_adjustments_company_date ON stock_adjustments(company_id, created_at DESC);

CREATE TABLE IF NOT EXISTS sync_events (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    branch_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    register_id INTEGER REFERENCES registers(id) ON DELETE SET NULL,
    device_id BIGINT REFERENCES devices(id) ON DELETE SET NULL,
    client_id VARCHAR(120) NOT NULL,
    sync_key VARCHAR(160) NOT NULL,
    client_sequence BIGINT,
    server_sequence BIGSERIAL,
    direction VARCHAR(20) NOT NULL CHECK (direction IN ('upload', 'download')),
    status VARCHAR(30) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'applied', 'conflict', 'failed')),
    conflict_reason TEXT,
    resolved_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMP,
    payload JSONB NOT NULL DEFAULT '{}',
    ip_address INET,
    geo_location JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    applied_at TIMESTAMP,
    UNIQUE (company_id, sync_key)
);

CREATE INDEX IF NOT EXISTS idx_sync_device_status ON sync_events(company_id, client_id, status, created_at);

CREATE TABLE IF NOT EXISTS device_logs (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    register_id INTEGER REFERENCES registers(id) ON DELETE SET NULL,
    device_id BIGINT REFERENCES devices(id) ON DELETE SET NULL,
    event_type VARCHAR(80) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'info',
    app_version VARCHAR(60),
    ip_address INET,
    user_agent TEXT,
    geo_country VARCHAR(80),
    geo_city VARCHAR(120),
    latitude NUMERIC(10, 7),
    longitude NUMERIC(10, 7),
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS login_events (
    id BIGSERIAL PRIMARY KEY,
    company_id INTEGER REFERENCES companies(id) ON DELETE SET NULL,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
    device_id BIGINT REFERENCES devices(id) ON DELETE SET NULL,
    ip_address INET,
    user_agent TEXT,
    status VARCHAR(30) NOT NULL CHECK (status IN ('success', 'failed')),
    failure_reason TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_device_logs_company_date ON device_logs(company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_events_user_date ON login_events(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS archived_sales_receipts (LIKE sales_receipts INCLUDING ALL);
CREATE TABLE IF NOT EXISTS archived_audit_events (LIKE audit_events INCLUDING ALL);
CREATE TABLE IF NOT EXISTS archived_sync_events (LIKE sync_events INCLUDING ALL);

CREATE TABLE IF NOT EXISTS compliance_controls (
    id SERIAL PRIMARY KEY,
    framework VARCHAR(80) NOT NULL,
    control_key VARCHAR(80) NOT NULL,
    title VARCHAR(180) NOT NULL,
    status VARCHAR(40) NOT NULL DEFAULT 'mapped',
    evidence_hint TEXT,
    UNIQUE (framework, control_key)
);
