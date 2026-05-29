import express from "express";
import { pool, query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

router.use(authenticateToken);

function buildReceiptNumber(id) {
  return `RCP-${String(id).padStart(6, "0")}`;
}

function buildInvoiceNumber(id) {
  return `INV-${String(id).padStart(5, "0")}`;
}

function getRequestIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string") {
    return forwardedFor.split(",")[0].trim();
  }

  return req.ip || null;
}

router.get("/setup", async (req, res) => {
  const companyId = req.user.companyId;
  const [locations, registers, openShift, receipts] = await Promise.all([
    query(
      `SELECT id, name, channel, city, country_code
       FROM locations
       WHERE company_id = $1
       ORDER BY id ASC`,
      [companyId]
    ),
    query(
      `SELECT r.id, r.location_id, r.name, r.code, r.status
       FROM registers r
       WHERE r.company_id = $1 AND r.status = 'active'
       ORDER BY r.id ASC`,
      [companyId]
    ),
    query(
      `SELECT s.id, s.location_id, s.register_id, s.opening_float, s.opened_at,
              r.name AS register_name, l.name AS location_name
       FROM cashier_shifts s
       JOIN registers r ON r.id = s.register_id
       JOIN locations l ON l.id = s.location_id
       WHERE s.company_id = $1 AND s.opened_by = $2 AND s.status = 'open'
       ORDER BY s.opened_at DESC
       LIMIT 1`,
      [companyId, req.user.id]
    ),
    query(
      `SELECT id, receipt_number, customer_name, total_amount, currency, payment_method, created_at
       FROM sales_receipts
       WHERE company_id = $1
       ORDER BY id DESC
       LIMIT 10`,
      [companyId]
    ),
  ]);

  res.json({
    locations: locations.rows,
    registers: registers.rows,
    openShift: openShift.rows[0] || null,
    recentReceipts: receipts.rows,
  });
});

router.post(
  "/shifts/open",
  authorizeRoles("owner", "admin", "manager", "cashier"),
  async (req, res) => {
    const { locationId, registerId, openingFloat = 0 } = req.body;

    if (!locationId || !registerId) {
      return res.status(400).json({ message: "Location and register are required." });
    }

    const register = await query(
      `SELECT id
       FROM registers
       WHERE id = $1 AND location_id = $2 AND company_id = $3 AND status = 'active'`,
      [registerId, locationId, req.user.companyId]
    );

    if (!register.rows[0]) {
      return res.status(404).json({ message: "Register not found for this branch." });
    }

    try {
      const result = await query(
        `INSERT INTO cashier_shifts (company_id, location_id, register_id, opened_by, opening_float)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, location_id, register_id, opening_float, opened_at, status`,
        [req.user.companyId, locationId, registerId, req.user.id, openingFloat]
      );

      await query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1, $2, 'shift.opened', 'cashier_shift', $3, $4)`,
        [req.user.companyId, req.user.id, String(result.rows[0].id), { registerId, locationId }]
      );

      res.status(201).json(result.rows[0]);
    } catch (error) {
      if (error.code === "23505") {
        return res.status(409).json({ message: "This register already has an open shift." });
      }

      throw error;
    }
  }
);

router.post(
  "/shifts/:id/close",
  authorizeRoles("owner", "admin", "manager", "cashier"),
  async (req, res) => {
    const { closingCash = 0, notes } = req.body;
    const shiftResult = await query(
      `SELECT id, opening_float
       FROM cashier_shifts
       WHERE id = $1 AND company_id = $2 AND status = 'open'`,
      [req.params.id, req.user.companyId]
    );

    const shift = shiftResult.rows[0];
    if (!shift) {
      return res.status(404).json({ message: "Open shift not found." });
    }

    const cashSales = await query(
      `SELECT COALESCE(SUM(total_amount), 0)::numeric AS cash_total
       FROM sales_receipts
       WHERE company_id = $1 AND shift_id = $2 AND payment_method = 'cash' AND status = 'completed'`,
      [req.user.companyId, req.params.id]
    );

    const expectedCash = Number(shift.opening_float) + Number(cashSales.rows[0].cash_total || 0);
    const result = await query(
      `UPDATE cashier_shifts
       SET status = 'closed',
           closed_by = $3,
           closing_cash = $4,
           expected_cash = $5,
           notes = $6,
           closed_at = NOW()
       WHERE id = $1 AND company_id = $2
       RETURNING id, status, opening_float, closing_cash, expected_cash, opened_at, closed_at`,
      [req.params.id, req.user.companyId, req.user.id, closingCash, expectedCash.toFixed(2), notes || null]
    );

    await query(
      `INSERT INTO audit_events (company_id, actor_user_id, action, entity_type, entity_id, metadata)
       VALUES ($1, $2, 'shift.closed', 'cashier_shift', $3, $4)`,
      [
        req.user.companyId,
        req.user.id,
        String(req.params.id),
        { closingCash: Number(closingCash), expectedCash },
      ]
    );

    res.json(result.rows[0]);
  }
);

router.post(
  "/checkout",
  authorizeRoles("owner", "admin", "manager", "cashier"),
  async (req, res) => {
      const {
      shiftId,
      locationId,
      registerId,
      deviceId,
      customerName = "Walk-in Customer",
      customerEmail,
      customerId,
      currency = req.user.currency || "AED",
      taxRate = 0,
      discountAmount = 0,
      paymentMethod = "cash",
      idempotencyKey,
      offlineCreatedAt,
      items = [],
    } = req.body;

    if (!shiftId || !locationId || !registerId || !idempotencyKey) {
      return res.status(400).json({ message: "Shift, branch, register, and idempotency key are required." });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "At least one cart item is required." });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const existing = await client.query(
        `SELECT id, receipt_number, total_amount, currency, payment_method, created_at
         FROM sales_receipts
         WHERE company_id = $1 AND idempotency_key = $2`,
        [req.user.companyId, idempotencyKey]
      );

      if (existing.rows[0]) {
        await client.query("COMMIT");
        return res.json({ ...existing.rows[0], duplicate: true });
      }

      const shift = await client.query(
        `SELECT id
         FROM cashier_shifts
         WHERE id = $1 AND company_id = $2 AND location_id = $3 AND register_id = $4 AND status = 'open'`,
        [shiftId, req.user.companyId, locationId, registerId]
      );

      if (!shift.rows[0]) {
        throw new Error("Checkout requires an open shift for the selected register.");
      }

      const invoiceInsert = await client.query(
        `INSERT INTO invoices (company_id, customer_id, invoice_number, customer_name, customer_email, status, currency, total_amount, created_by)
         VALUES ($1, $2, 'PENDING', $3, $4, 'paid', $5, 0, $6)
         RETURNING id`,
        [req.user.companyId, customerId || null, customerName, customerEmail || null, currency, req.user.id]
      );

      const invoiceId = invoiceInsert.rows[0].id;
      let subtotal = 0;
      const savedLines = [];

      for (const entry of items) {
        const parsedQuantity = Number(entry.quantity);
        const lineDiscount = Number(entry.discountAmount || 0);

        if (!entry.itemId || Number.isNaN(parsedQuantity) || parsedQuantity <= 0) {
          throw new Error("Each cart line must include a valid item and quantity.");
        }

        const itemResult = await client.query(
          `SELECT i.id, i.name, i.sku, i.price, ibs.quantity_on_hand
           FROM items i
           JOIN item_branch_stock ibs
             ON ibs.company_id = i.company_id
            AND ibs.item_id = i.id
            AND ibs.location_id = $3
           WHERE i.id = $1 AND i.company_id = $2
           FOR UPDATE OF ibs`,
          [entry.itemId, req.user.companyId, locationId]
        );

        const item = itemResult.rows[0];
        if (!item) {
          throw new Error(`Selected item ${entry.itemId} was not found.`);
        }

        if (Number(item.quantity_on_hand) < parsedQuantity) {
          throw new Error(`Not enough stock for ${item.name}.`);
        }

        const unitPrice = Number(item.price);
        const lineTotal = Math.max(unitPrice * parsedQuantity - lineDiscount, 0);
        subtotal += lineTotal;

        await client.query(
          `INSERT INTO invoice_items (invoice_id, item_id, item_name, sku, quantity, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [invoiceId, item.id, item.name, item.sku, parsedQuantity, unitPrice, lineTotal.toFixed(2)]
        );

        savedLines.push({
          itemId: item.id,
          itemName: item.name,
          sku: item.sku,
          quantity: parsedQuantity,
          unitPrice,
          discountAmount: lineDiscount,
          lineTotal,
        });

        const stockUpdate = await client.query(
          `UPDATE item_branch_stock
           SET quantity_on_hand = quantity_on_hand - $4,
               updated_at = NOW()
           WHERE company_id = $1
             AND location_id = $2
             AND item_id = $3
             AND quantity_on_hand >= $4
           RETURNING quantity_on_hand`,
          [req.user.companyId, locationId, item.id, parsedQuantity]
        );

        if (!stockUpdate.rows[0]) {
          throw new Error(`Not enough branch stock for ${item.name}.`);
        }

        await client.query(
          `UPDATE items
           SET stock_quantity = GREATEST(stock_quantity - $2, 0),
               updated_at = NOW()
           WHERE id = $1 AND company_id = $3`,
          [item.id, parsedQuantity, req.user.companyId]
        );

        await client.query(
          `INSERT INTO inventory_movements (company_id, location_id, item_id, movement_type, quantity_delta, reference_type, reference_id, notes, created_by)
           VALUES ($1, $2, $3, 'sale', $4, 'invoice', $5, 'POS checkout', $6)`,
          [req.user.companyId, locationId, item.id, -parsedQuantity, invoiceId, req.user.id]
        );

        await client.query(
          `INSERT INTO stock_ledger (company_id, location_id, item_id, movement_type, quantity_delta, balance_after, reference_type, reference_id, idempotency_key, notes, created_by)
           VALUES ($1, $2, $3, 'sale', $4, $5, 'invoice', $6, $7, 'POS checkout', $8)`,
          [
            req.user.companyId,
            locationId,
            item.id,
            -parsedQuantity,
            stockUpdate.rows[0].quantity_on_hand,
            invoiceId,
            `${idempotencyKey}-${item.id}`,
            req.user.id,
          ]
        );
      }

      const saleDiscount = Number(discountAmount || 0);
      const taxableAmount = Math.max(subtotal - saleDiscount, 0);
      const taxAmount = taxableAmount * (Number(taxRate) / 100);
      const totalAmount = taxableAmount + taxAmount;
      const invoiceNumber = buildInvoiceNumber(invoiceId);

      const invoiceUpdate = await client.query(
        `UPDATE invoices
         SET invoice_number = $2,
             tax_amount = $3,
             total_amount = $4,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, invoice_number`,
        [invoiceId, invoiceNumber, taxAmount.toFixed(2), totalAmount.toFixed(2)]
      );

      const pendingReceipt = await client.query(
        `INSERT INTO sales_receipts (company_id, location_id, register_id, device_id, shift_id, invoice_id, receipt_number,
                                     idempotency_key, customer_name, subtotal, discount_amount, tax_amount,
                                     total_amount, currency, payment_method, offline_created_at, ip_address, user_agent, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
         RETURNING id`,
        [
          req.user.companyId,
          locationId,
          registerId,
          deviceId || null,
          shiftId,
          invoiceId,
          idempotencyKey,
          customerName,
          subtotal.toFixed(2),
          saleDiscount.toFixed(2),
          taxAmount.toFixed(2),
          totalAmount.toFixed(2),
          currency,
          paymentMethod,
          offlineCreatedAt || null,
          getRequestIp(req),
          req.headers["user-agent"] || null,
          req.user.id,
        ]
      );

      const receiptId = pendingReceipt.rows[0].id;
      const receiptNumber = buildReceiptNumber(receiptId);

      for (const line of savedLines) {
        await client.query(
          `INSERT INTO sales_receipt_items (receipt_id, item_id, item_name, sku, quantity, unit_price, discount_amount, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            receiptId,
            line.itemId,
            line.itemName,
            line.sku,
            line.quantity,
            line.unitPrice,
            line.discountAmount.toFixed(2),
            line.lineTotal.toFixed(2),
          ]
        );
      }

      const receiptResult = await client.query(
        `UPDATE sales_receipts
         SET receipt_number = $2
         WHERE id = $1
         RETURNING id, receipt_number, subtotal, discount_amount, tax_amount, total_amount,
                   currency, payment_method, created_at`,
        [receiptId, receiptNumber]
      );

      await client.query(
        `INSERT INTO payments (company_id, invoice_id, provider, method, status, amount, currency, iso20022_reference, card_token_reference)
         VALUES ($1, $2, $3, $4, 'captured', $5, $6, $7, $8)`,
        [
          req.user.companyId,
          invoiceId,
          paymentMethod === "card" ? "tokenized-psp" : "manual",
          paymentMethod,
          totalAmount.toFixed(2),
          currency,
          `VPS-POS-${receiptId}-${Date.now()}`,
          paymentMethod === "card" ? `tok_pos_${receiptId}` : null,
        ]
      );

      if (paymentMethod === "cash") {
        await client.query(
          `INSERT INTO cash_ledger (company_id, location_id, register_id, shift_id, movement_type, amount, currency, reference_type, reference_id, created_by)
           VALUES ($1, $2, $3, $4, 'sale', $5, $6, 'sales_receipt', $7, $8)`,
          [
            req.user.companyId,
            locationId,
            registerId,
            shiftId,
            totalAmount.toFixed(2),
            currency,
            receiptId,
            req.user.id,
          ]
        );
      }

      await client.query(
        `INSERT INTO tax_ledger (company_id, location_id, reference_type, reference_id, taxable_amount, tax_amount, currency)
         VALUES ($1, $2, 'sales_receipt', $3, $4, $5, $6)`,
        [
          req.user.companyId,
          locationId,
          receiptId,
          taxableAmount.toFixed(2),
          taxAmount.toFixed(2),
          currency,
        ]
      );

      const paymentAccountCode =
        paymentMethod === "cash" ? "1000" : paymentMethod === "mobile_money" ? "1200" : "1100";
      const accountsResult = await client.query(
        `SELECT id, account_code
         FROM chart_of_accounts
         WHERE company_id = $1 AND account_code = ANY($2)`,
        [req.user.companyId, [paymentAccountCode, "4000", "2000"]]
      );
      const accountByCode = Object.fromEntries(
        accountsResult.rows.map((account) => [account.account_code, account.id])
      );

      if (accountByCode[paymentAccountCode] && accountByCode["4000"]) {
        const journal = await client.query(
          `INSERT INTO accounting_journals (company_id, location_id, journal_number, source_type, source_id, currency, posted_by)
           VALUES ($1, $2, $3, 'sales_receipt', $4, $5, $6)
           RETURNING id`,
          [
            req.user.companyId,
            locationId,
            `JRNL-POS-${receiptId}`,
            receiptId,
            currency,
            req.user.id,
          ]
        );

        await client.query(
          `INSERT INTO accounting_journal_lines (journal_id, account_id, description, debit, credit)
           VALUES ($1, $2, 'POS payment clearing', $3, 0),
                  ($1, $4, 'POS sales revenue', 0, $5)`,
          [
            journal.rows[0].id,
            accountByCode[paymentAccountCode],
            totalAmount.toFixed(2),
            accountByCode["4000"],
            taxableAmount.toFixed(2),
          ]
        );

        if (taxAmount > 0 && accountByCode["2000"]) {
          await client.query(
            `INSERT INTO accounting_journal_lines (journal_id, account_id, description, debit, credit)
             VALUES ($1, $2, 'VAT payable', 0, $3)`,
            [journal.rows[0].id, accountByCode["2000"], taxAmount.toFixed(2)]
          );
        }
      }

      await client.query(
        `INSERT INTO audit_events (company_id, location_id, actor_user_id, action, entity_type, entity_id, metadata, ip_address, user_agent, device_id)
         VALUES ($1, $2, $3, 'pos.checkout.completed', 'sales_receipt', $4, $5, $6, $7, $8)`,
        [
          req.user.companyId,
          locationId,
          req.user.id,
          String(receiptId),
          { invoiceId, receiptNumber, paymentMethod, totalAmount },
          getRequestIp(req),
          req.headers["user-agent"] || null,
          deviceId || null,
        ]
      );

      await client.query("COMMIT");

      res.status(201).json({
        ...receiptResult.rows[0],
        invoice: invoiceUpdate.rows[0],
        items: savedLines,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      res.status(400).json({ message: error.message || "Checkout failed." });
    } finally {
      client.release();
    }
  }
);

export default router;
