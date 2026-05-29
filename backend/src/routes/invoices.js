import express from "express";
import { query, pool } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

router.use(authenticateToken);

function buildInvoiceNumber(id) {
  return `INV-${String(id).padStart(5, "0")}`;
}

router.get("/", async (req, res) => {
  const result = await query(
    `SELECT id, invoice_number, customer_name, customer_email, status, total_amount,
            currency, tax_amount, created_by, created_at, updated_at
     FROM invoices
     WHERE company_id = $1
     ORDER BY id DESC`
    ,
    [req.user.companyId]
  );

  return res.json(result.rows);
});

router.get("/:id", async (req, res) => {
  const invoiceResult = await query(
    `SELECT id, invoice_number, customer_name, customer_email, status, total_amount,
            created_by, created_at, updated_at
     FROM invoices
     WHERE id = $1 AND company_id = $2`,
    [req.params.id, req.user.companyId]
  );

  const invoice = invoiceResult.rows[0];
  if (!invoice) {
    return res.status(404).json({ message: "Invoice not found." });
  }

  const itemsResult = await query(
    `SELECT id, invoice_id, item_id, item_name, sku, quantity, unit_price, line_total
     FROM invoice_items
     WHERE invoice_id = $1
     ORDER BY id ASC`,
    [req.params.id]
  );

  return res.json({
    ...invoice,
    items: itemsResult.rows,
  });
});

router.post(
  "/",
  authorizeRoles("owner", "admin", "manager", "cashier"),
  async (req, res) => {
    const {
      customerName,
      customerEmail,
      customerId,
      status = "issued",
      currency = "AED",
      taxRate = 0,
      paymentMethod,
      items = [],
    } = req.body;

    if (!customerName) {
      return res.status(400).json({ message: "Customer name is required." });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "At least one invoice item is required." });
    }

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const invoiceInsert = await client.query(
        `INSERT INTO invoices (company_id, customer_id, invoice_number, customer_name, customer_email, status, currency, total_amount, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, invoice_number, customer_name, customer_email, status, total_amount,
                   currency, tax_amount, created_by, created_at, updated_at`,
        [req.user.companyId, customerId || null, "PENDING", customerName, customerEmail || null, status, currency, 0, req.user.id]
      );

      const invoice = invoiceInsert.rows[0];
      let totalAmount = 0;
      const savedItems = [];

      for (const entry of items) {
        const { itemId, quantity } = entry;
        const parsedQuantity = Number(quantity);

        if (!itemId || Number.isNaN(parsedQuantity) || parsedQuantity <= 0) {
          throw new Error("Each invoice line must include a valid item and quantity.");
        }

        const itemResult = await client.query(
          `SELECT id, name, sku, price, stock_quantity
           FROM items
           WHERE id = $1 AND company_id = $2`,
          [itemId, req.user.companyId]
        );

        const item = itemResult.rows[0];
        if (!item) {
          throw new Error(`Selected item ${itemId} was not found.`);
        }

        if (item.stock_quantity < parsedQuantity) {
          throw new Error(`Not enough stock for ${item.name}.`);
        }

        const unitPrice = Number(item.price);
        const lineTotal = unitPrice * parsedQuantity;
        totalAmount += lineTotal;

        const invoiceItemInsert = await client.query(
          `INSERT INTO invoice_items (invoice_id, item_id, item_name, sku, quantity, unit_price, line_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           RETURNING id, invoice_id, item_id, item_name, sku, quantity, unit_price, line_total`,
          [
            invoice.id,
            item.id,
            item.name,
            item.sku,
            parsedQuantity,
            unitPrice,
            lineTotal,
          ]
        );

        await client.query(
          `UPDATE items
           SET stock_quantity = stock_quantity - $2,
               updated_at = NOW()
           WHERE id = $1`,
          [item.id, parsedQuantity]
        );

        savedItems.push(invoiceItemInsert.rows[0]);
      }

      const taxAmount = totalAmount * (Number(taxRate) / 100);
      const grandTotal = totalAmount + taxAmount;
      const invoiceNumber = buildInvoiceNumber(invoice.id);
      const invoiceUpdate = await client.query(
        `UPDATE invoices
         SET invoice_number = $2,
             total_amount = $3,
             tax_amount = $4,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id, invoice_number, customer_name, customer_email, status, total_amount,
                   currency, tax_amount, created_by, created_at, updated_at`,
        [invoice.id, invoiceNumber, grandTotal.toFixed(2), taxAmount.toFixed(2)]
      );

      if (paymentMethod) {
        await client.query(
          `INSERT INTO payments (company_id, invoice_id, provider, method, status, amount, currency, iso20022_reference, card_token_reference)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
          [
            req.user.companyId,
            invoice.id,
            paymentMethod === "card" ? "tokenized-psp" : "manual",
            paymentMethod,
            status === "paid" ? "captured" : "authorized",
            grandTotal.toFixed(2),
            currency,
            `VPS-${invoice.id}-${Date.now()}`,
            paymentMethod === "card" ? `tok_${invoice.id}` : null,
          ]
        );
      }

      await client.query(
        `INSERT INTO audit_events (company_id, actor_user_id, action, entity_type, entity_id, metadata)
         VALUES ($1, $2, 'invoice.created', 'invoice', $3, $4)`,
        [req.user.companyId, req.user.id, String(invoice.id), { status, currency }]
      );

      await client.query("COMMIT");

      return res.status(201).json({
        ...invoiceUpdate.rows[0],
        items: savedItems,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      return res.status(400).json({ message: error.message || "Failed to create invoice." });
    } finally {
      client.release();
    }
  }
);

export default router;
