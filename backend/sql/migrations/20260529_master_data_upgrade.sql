ALTER TABLE items
  ADD COLUMN IF NOT EXISTS location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS item_code VARCHAR(80),
  ADD COLUMN IF NOT EXISTS barcode VARCHAR(80),
  ADD COLUMN IF NOT EXISTS brand VARCHAR(100),
  ADD COLUMN IF NOT EXISTS unit VARCHAR(40) NOT NULL DEFAULT 'pcs',
  ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS wholesale_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(7, 4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS opening_stock INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS batch_number VARCHAR(80),
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS default_supplier_id BIGINT,
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_ip INET,
  ADD COLUMN IF NOT EXISTS updated_ip INET,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE items
SET item_code = COALESCE(item_code, sku),
    barcode = COALESCE(barcode, gtin),
    purchase_price = COALESCE(NULLIF(purchase_price, 0), price),
    wholesale_price = COALESCE(NULLIF(wholesale_price, 0), price),
    opening_stock = COALESCE(NULLIF(opening_stock, 0), stock_quantity)
WHERE item_code IS NULL OR barcode IS NULL OR opening_stock = 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_items_item_code_unique
  ON items(company_id, item_code)
  WHERE item_code IS NOT NULL AND is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_items_barcode_unique
  ON items(company_id, barcode)
  WHERE barcode IS NOT NULL AND barcode <> '' AND is_deleted = FALSE;

ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS customer_code VARCHAR(80),
  ADD COLUMN IF NOT EXISTS customer_type VARCHAR(30) NOT NULL DEFAULT 'Retail',
  ADD COLUMN IF NOT EXISTS tax_registration_number VARCHAR(80),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city VARCHAR(120),
  ADD COLUMN IF NOT EXISTS country VARCHAR(80),
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS loyalty_points INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_percentage NUMERIC(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_ip INET,
  ADD COLUMN IF NOT EXISTS updated_ip INET,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE customers
SET customer_code = COALESCE(customer_code, 'CUS-' || id),
    customer_type = CASE
      WHEN LOWER(segment) = 'wholesale' THEN 'Wholesale'
      WHEN LOWER(segment) = 'credit' THEN 'Credit'
      ELSE 'Retail'
    END,
    opening_balance = COALESCE(NULLIF(opening_balance, 0), balance)
WHERE customer_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_code_unique
  ON customers(company_id, customer_code)
  WHERE customer_code IS NOT NULL AND is_deleted = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_customers_phone_unique
  ON customers(company_id, phone)
  WHERE phone IS NOT NULL AND phone <> '' AND is_deleted = FALSE;

ALTER TABLE suppliers
  ADD COLUMN IF NOT EXISTS location_id INTEGER REFERENCES locations(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS supplier_code VARCHAR(80),
  ADD COLUMN IF NOT EXISTS contact_person VARCHAR(150),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city VARCHAR(120),
  ADD COLUMN IF NOT EXISTS country VARCHAR(80),
  ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_terms VARCHAR(120),
  ADD COLUMN IF NOT EXISTS opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS current_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS bank_name VARCHAR(160),
  ADD COLUMN IF NOT EXISTS bank_account_number VARCHAR(120),
  ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_ip INET,
  ADD COLUMN IF NOT EXISTS updated_ip INET,
  ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();

UPDATE suppliers
SET supplier_code = COALESCE(supplier_code, 'SUP-' || id),
    current_balance = COALESCE(NULLIF(current_balance, 0), opening_balance)
WHERE supplier_code IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_suppliers_code_unique
  ON suppliers(company_id, supplier_code)
  WHERE supplier_code IS NOT NULL AND is_deleted = FALSE;

ALTER TABLE purchase_orders DROP CONSTRAINT IF EXISTS purchase_orders_status_check;
ALTER TABLE purchase_orders
  ADD CONSTRAINT purchase_orders_status_check
  CHECK (status IN ('draft', 'pending', 'partially_received', 'received', 'cancelled'));
