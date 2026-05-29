import express from "express";
import { pool, query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

router.use(authenticateToken);

function docNumber(prefix, id) {
  return `${prefix}-${String(id).padStart(6, "0")}`;
}

async function getItem(client, companyId, itemId) {
  const result = await client.query(
    `SELECT id, name, sku, price
     FROM items
     WHERE id = $1 AND company_id = $2`,
    [itemId, companyId]
  );

  return result.rows[0];
}

async function ensureBranchStock(client, companyId, locationId, itemId, reorderLevel = 5) {
  await client.query(
    `INSERT INTO item_branch_stock (company_id, location_id, item_id, quantity_on_hand, reorder_level)
     VALUES ($1, $2, $3, 0, $4)
     ON CONFLICT (company_id, location_id, item_id) DO NOTHING`,
    [companyId, locationId, itemId, reorderLevel]
  );
}

router.get("/setup", async (req, res) => {
  const [locations, items, suppliers] = await Promise.all([
    query(
      `SELECT id, name, city, country_code
       FROM locations
       WHERE company_id = $1
       ORDER BY name`,
      [req.user.companyId]
    ),
    query(
      `SELECT id, name, sku, price, currency
       FROM items
       WHERE company_id = $1
       ORDER BY name`,
      [req.user.companyId]
    ),
    query(
      `SELECT id, name, email, phone
       FROM suppliers
       WHERE company_id = $1 AND status = 'active' AND is_deleted = FALSE
       ORDER BY name`,
      [req.user.companyId]
    ),
  ]);

  res.json({ locations: locations.rows, items: items.rows, suppliers: suppliers.rows });
});

router.get("/purchase-orders/pending", async (req, res) => {
  const result = await query(
    `SELECT po.id, po.order_number, po.status, po.currency, po.total_amount,
            po.created_at, l.name AS branch_name, s.name AS supplier_name
     FROM purchase_orders po
     LEFT JOIN locations l ON l.id = po.location_id
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.company_id = $1 AND po.status IN ('draft', 'pending', 'partially_received')
     ORDER BY po.created_at DESC`,
    [req.user.companyId]
  );

  res.json(result.rows);
});

router.get("/stock-card", async (req, res) => {
  const { itemId, locationId, fromDate = "", toDate = "" } = req.query;

  if (!itemId) {
    return res.status(400).json({ message: "Item is required for stock card." });
  }

  const item = await query(
    `SELECT id, item_code, sku, barcode, name, category, unit, purchase_price, stock_quantity
     FROM items
     WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE`,
    [itemId, req.user.companyId]
  );

  if (!item.rows[0]) {
    return res.status(404).json({ message: "Item not found." });
  }

  let resolvedLocationId = locationId || req.user.branchId || "";
  if (!resolvedLocationId) {
    const firstLocation = await query(
      `SELECT id FROM locations WHERE company_id = $1 ORDER BY name LIMIT 1`,
      [req.user.companyId]
    );
    resolvedLocationId = firstLocation.rows[0]?.id || "";
  }

  if (!resolvedLocationId) {
    return res.status(400).json({ message: "Branch is required for stock card." });
  }

  const location = await query(
    `SELECT id, name, city, country_code
     FROM locations
     WHERE id = $1 AND company_id = $2`,
    [resolvedLocationId, req.user.companyId]
  );

  if (!location.rows[0]) {
    return res.status(404).json({ message: "Branch not found." });
  }

  const filters = ["sl.company_id = $1", "sl.item_id = $2", "sl.location_id = $3"];
  const params = [req.user.companyId, itemId, resolvedLocationId];

  if (fromDate) {
    params.push(fromDate);
    filters.push(`sl.created_at >= $${params.length}::date`);
  }

  if (toDate) {
    params.push(toDate);
    filters.push(`sl.created_at < ($${params.length}::date + INTERVAL '1 day')`);
  }

  const opening = fromDate
    ? await query(
        `SELECT balance_after
         FROM stock_ledger
         WHERE company_id = $1
           AND item_id = $2
           AND location_id = $3
           AND created_at < $4::date
         ORDER BY created_at DESC, id DESC
         LIMIT 1`,
        [req.user.companyId, itemId, resolvedLocationId, fromDate]
      )
    : { rows: [] };

  const movements = await query(
    `SELECT sl.id,
            sl.created_at,
            sl.movement_type,
            sl.quantity_delta,
            CASE WHEN sl.quantity_delta > 0 THEN sl.quantity_delta ELSE 0 END AS received_qty,
            CASE WHEN sl.quantity_delta < 0 THEN ABS(sl.quantity_delta) ELSE 0 END AS issued_qty,
            sl.balance_after,
            sl.reference_type,
            sl.reference_id,
            sl.notes,
            COALESCE(gri.unit_cost, cost_item.purchase_price, 0) AS cost_price,
            ABS(sl.quantity_delta) * COALESCE(gri.unit_cost, cost_item.purchase_price, 0) AS total_cost,
            COALESCE(
              inv.invoice_number,
              gr.grn_number,
              st.transfer_number,
              sa.adjustment_number,
              CASE
                WHEN sl.reference_type IN ('bootstrap', 'item_master') THEN 'Opening Stock'
                ELSE UPPER(sl.reference_type) || '-' || COALESCE(sl.reference_id::text, sl.id::text)
              END
            ) AS reference_number,
            u.name AS created_by_name
     FROM stock_ledger sl
     LEFT JOIN items cost_item
       ON cost_item.id = sl.item_id
      AND cost_item.company_id = sl.company_id
     LEFT JOIN invoices inv
       ON sl.reference_type = 'invoice'
      AND inv.id = sl.reference_id
      AND inv.company_id = sl.company_id
     LEFT JOIN goods_receipts gr
       ON sl.reference_type = 'grn'
      AND gr.id = sl.reference_id
      AND gr.company_id = sl.company_id
     LEFT JOIN goods_receipt_items gri
       ON gri.goods_receipt_id = gr.id
      AND gri.item_id = sl.item_id
     LEFT JOIN stock_transfers st
       ON sl.reference_type = 'stock_transfer'
      AND st.id = sl.reference_id
      AND st.company_id = sl.company_id
     LEFT JOIN stock_adjustments sa
       ON sl.reference_type = 'stock_adjustment'
      AND sa.id = sl.reference_id
      AND sa.company_id = sl.company_id
     LEFT JOIN users u ON u.id = sl.created_by
     WHERE ${filters.join(" AND ")}
     ORDER BY sl.created_at ASC, sl.id ASC`,
    params
  );

  const totals = movements.rows.reduce(
    (summary, movement) => ({
      received: summary.received + Number(movement.received_qty || 0),
      issued: summary.issued + Number(movement.issued_qty || 0),
      costValue: summary.costValue + Number(movement.total_cost || 0),
    }),
    { received: 0, issued: 0, costValue: 0 }
  );

  const openingBalance = Number(opening.rows[0]?.balance_after || 0);
  const closingBalance = movements.rows.length
    ? Number(movements.rows[movements.rows.length - 1].balance_after)
    : openingBalance;

  res.json({
    item: item.rows[0],
    location: location.rows[0],
    fromDate: fromDate || null,
    toDate: toDate || null,
    openingBalance,
    closingBalance,
    totals,
    movements: movements.rows,
  });
});

router.get("/purchase-orders/:id", async (req, res) => {
  const order = await query(
    `SELECT po.*, l.name AS branch_name, s.name AS supplier_name
     FROM purchase_orders po
     LEFT JOIN locations l ON l.id = po.location_id
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.id = $1 AND po.company_id = $2`,
    [req.params.id, req.user.companyId]
  );

  if (!order.rows[0]) {
    return res.status(404).json({ message: "Purchase order not found." });
  }

  const items = await query(
    `SELECT item_id AS "itemId",
            item_name AS "itemName",
            sku,
            quantity_ordered AS "quantityOrdered",
            quantity_received AS "quantityReceived",
            GREATEST(quantity_ordered - quantity_received, 0) AS quantity,
            unit_cost AS "unitCost",
            line_total AS "lineTotal"
     FROM purchase_order_items
     WHERE purchase_order_id = $1
     ORDER BY id ASC`,
    [req.params.id]
  );

  res.json({ ...order.rows[0], items: items.rows });
});

router.get("/purchase-requests", async (req, res) => {
  const { status = "" } = req.query;
  const params = [req.user.companyId];
  const where = ["pr.company_id = $1"];

  if (status) {
    params.push(status);
    where.push(`pr.status = $${params.length}`);
  }

  const result = await query(
    `SELECT pr.id, pr.request_number, pr.status, pr.reason, pr.created_at,
            l.name AS branch_name, u.name AS requested_by_name,
            COALESCE(
              json_agg(
                json_build_object(
                  'itemId', pri.item_id,
                  'itemName', pri.item_name,
                  'sku', pri.sku,
                  'quantity', pri.quantity,
                  'unitCost', pri.estimated_unit_cost
                )
              ) FILTER (WHERE pri.id IS NOT NULL),
              '[]'
            ) AS items
     FROM purchase_requests pr
     LEFT JOIN locations l ON l.id = pr.location_id
     LEFT JOIN users u ON u.id = pr.requested_by
     LEFT JOIN purchase_request_items pri ON pri.purchase_request_id = pr.id
     WHERE ${where.join(" AND ")}
     GROUP BY pr.id, l.name, u.name
     ORDER BY pr.created_at DESC`,
    params
  );

  res.json(result.rows);
});

router.get("/purchase-requests/:id", async (req, res) => {
  const request = await query(
    `SELECT pr.*, l.name AS branch_name
     FROM purchase_requests pr
     LEFT JOIN locations l ON l.id = pr.location_id
     WHERE pr.id = $1 AND pr.company_id = $2`,
    [req.params.id, req.user.companyId]
  );

  if (!request.rows[0]) {
    return res.status(404).json({ message: "Purchase request not found." });
  }

  const items = await query(
    `SELECT item_id AS "itemId", item_name AS "itemName", sku, quantity, estimated_unit_cost AS "unitCost"
     FROM purchase_request_items
     WHERE purchase_request_id = $1
     ORDER BY id ASC`,
    [req.params.id]
  );

  res.json({ ...request.rows[0], items: items.rows });
});

router.post("/purchase-requests/:id/approve", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const result = await query(
    `UPDATE purchase_requests
     SET status = 'approved',
         approved_by = $3,
         approved_at = NOW()
     WHERE id = $1 AND company_id = $2 AND status = 'pending'
     RETURNING *`,
    [req.params.id, req.user.companyId, req.user.id]
  );

  if (!result.rows[0]) {
    return res.status(404).json({ message: "Pending purchase request not found." });
  }

  res.json(result.rows[0]);
});

router.post("/purchase-orders/:id/approve", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const result = await query(
    `UPDATE purchase_orders
     SET status = 'pending',
         updated_at = NOW()
     WHERE id = $1 AND company_id = $2 AND status = 'draft'
     RETURNING *`,
    [req.params.id, req.user.companyId]
  );

  if (!result.rows[0]) {
    return res.status(404).json({ message: "Draft purchase order not found." });
  }

  res.json(result.rows[0]);
});

router.post("/suppliers", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { name, email, phone, taxRegistrationNumber } = req.body;

  if (!name) {
    return res.status(400).json({ message: "Supplier name is required." });
  }

  const result = await query(
    `INSERT INTO suppliers (company_id, name, email, phone, tax_registration_number)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, email, phone, tax_registration_number, status`,
    [req.user.companyId, name, email || null, phone || null, taxRegistrationNumber || null]
  );

  res.status(201).json(result.rows[0]);
});

router.post("/purchase-requests", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { locationId, reason, items = [] } = req.body;

  if (!locationId || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: "Branch and request items are required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const draft = await client.query(
      `INSERT INTO purchase_requests (company_id, location_id, request_number, reason, requested_by)
       VALUES ($1, $2, 'PENDING', $3, $4)
       RETURNING id`,
      [req.user.companyId, locationId, reason || null, req.user.id]
    );

    const requestId = draft.rows[0].id;
    for (const line of items) {
      const item = await getItem(client, req.user.companyId, line.itemId);
      if (!item) throw new Error("Selected item was not found.");

      await client.query(
        `INSERT INTO purchase_request_items (purchase_request_id, item_id, item_name, sku, quantity, estimated_unit_cost)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [requestId, item.id, item.name, item.sku, Number(line.quantity), Number(line.unitCost || item.price || 0)]
      );
    }

    const result = await client.query(
      `UPDATE purchase_requests
       SET request_number = $2
       WHERE id = $1
       RETURNING *`,
      [requestId, docNumber("PR", requestId)]
    );

    await client.query("COMMIT");
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(400).json({ message: error.message || "Failed to create purchase request." });
  } finally {
    client.release();
  }
});

router.post("/purchase-orders", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { locationId, supplierId, purchaseRequestId, currency = "AED", taxRate = 0, autoApprove = false } = req.body;
  let { items = [] } = req.body;

  if (!locationId && !purchaseRequestId) {
    return res.status(400).json({ message: "Branch or purchase request is required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    let resolvedLocationId = locationId;

    if (purchaseRequestId) {
      const pr = await client.query(
        `SELECT id, location_id, status
         FROM purchase_requests
         WHERE id = $1 AND company_id = $2`,
        [purchaseRequestId, req.user.companyId]
      );
      if (!pr.rows[0]) throw new Error("Purchase request not found.");
      if (pr.rows[0].status !== "approved") throw new Error("Purchase request must be approved before PO generation.");
      resolvedLocationId = pr.rows[0].location_id;

      if (!Array.isArray(items) || items.length === 0) {
        const prItems = await client.query(
          `SELECT item_id AS "itemId", quantity, estimated_unit_cost AS "unitCost"
           FROM purchase_request_items
           WHERE purchase_request_id = $1`,
          [purchaseRequestId]
        );
        items = prItems.rows;
      }
    }

    if (!resolvedLocationId || !Array.isArray(items) || items.length === 0) {
      throw new Error("Branch and purchase order items are required.");
    }

    const draft = await client.query(
      `INSERT INTO purchase_orders (company_id, location_id, supplier_id, purchase_request_id, order_number, status, currency, ordered_by)
       VALUES ($1, $2, $3, $4, 'PENDING', $5, $6, $7)
       RETURNING id`,
      [req.user.companyId, resolvedLocationId, supplierId || null, purchaseRequestId || null, autoApprove ? "pending" : "draft", currency, req.user.id]
    );

    const orderId = draft.rows[0].id;
    let subtotal = 0;
    for (const line of items) {
      const item = await getItem(client, req.user.companyId, line.itemId);
      if (!item) throw new Error("Selected item was not found.");
      const quantity = Number(line.quantity);
      const unitCost = Number(line.unitCost || item.price || 0);
      const lineTotal = quantity * unitCost;
      subtotal += lineTotal;

      await client.query(
        `INSERT INTO purchase_order_items (purchase_order_id, item_id, item_name, sku, quantity_ordered, unit_cost, line_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [orderId, item.id, item.name, item.sku, quantity, unitCost, lineTotal]
      );
    }

    const taxAmount = subtotal * (Number(taxRate) / 100);
    const total = subtotal + taxAmount;
    const result = await client.query(
      `UPDATE purchase_orders
       SET order_number = $2,
           subtotal = $3,
           tax_amount = $4,
           total_amount = $5,
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [orderId, docNumber("PO", orderId), subtotal.toFixed(2), taxAmount.toFixed(2), total.toFixed(2)]
    );

    if (purchaseRequestId) {
      await client.query(
        `UPDATE purchase_requests
         SET status = 'converted'
         WHERE id = $1 AND company_id = $2`,
        [purchaseRequestId, req.user.companyId]
      );
    }

    await client.query("COMMIT");
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(400).json({ message: error.message || "Failed to create purchase order." });
  } finally {
    client.release();
  }
});

router.post("/grn", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { locationId, purchaseOrderId, supplierReference } = req.body;
  let { items = [] } = req.body;

  if (!locationId) {
    return res.status(400).json({ message: "Branch is required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    if (purchaseOrderId) {
      const order = await client.query(
        `SELECT id, status
         FROM purchase_orders
         WHERE id = $1 AND company_id = $2 AND location_id = $3`,
        [purchaseOrderId, req.user.companyId, locationId]
      );
      if (!order.rows[0]) throw new Error("Purchase order not found for this branch.");
      if (!["pending", "partially_received"].includes(order.rows[0].status)) {
        throw new Error("Purchase order must be approved before GRN.");
      }

      if (!Array.isArray(items) || items.length === 0) {
        const remaining = await client.query(
          `SELECT item_id AS "itemId",
                  GREATEST(quantity_ordered - quantity_received, 0) AS quantity,
                  unit_cost AS "unitCost"
           FROM purchase_order_items
           WHERE purchase_order_id = $1 AND quantity_received < quantity_ordered
           ORDER BY id ASC`,
          [purchaseOrderId]
        );
        items = remaining.rows;
      }
    }

    if (!Array.isArray(items) || items.length === 0) {
      throw new Error("GRN items are required.");
    }

    const draft = await client.query(
      `INSERT INTO goods_receipts (company_id, location_id, purchase_order_id, grn_number, supplier_reference, received_by)
       VALUES ($1, $2, $3, 'PENDING', $4, $5)
       RETURNING id`,
      [req.user.companyId, locationId, purchaseOrderId || null, supplierReference || null, req.user.id]
    );

    const grnId = draft.rows[0].id;
    for (const line of items) {
      const item = await getItem(client, req.user.companyId, line.itemId);
      if (!item) throw new Error("Selected item was not found.");
      const quantity = Number(line.quantity);
      const unitCost = Number(line.unitCost || item.price || 0);

      await ensureBranchStock(client, req.user.companyId, locationId, item.id);
      const stock = await client.query(
        `UPDATE item_branch_stock
         SET quantity_on_hand = quantity_on_hand + $4,
             updated_at = NOW()
         WHERE company_id = $1 AND location_id = $2 AND item_id = $3
         RETURNING quantity_on_hand`,
        [req.user.companyId, locationId, item.id, quantity]
      );

      await client.query(
        `INSERT INTO goods_receipt_items (goods_receipt_id, item_id, item_name, sku, quantity_received, unit_cost)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [grnId, item.id, item.name, item.sku, quantity, unitCost]
      );

      await client.query(
        `INSERT INTO stock_ledger (company_id, location_id, item_id, movement_type, quantity_delta, balance_after, reference_type, reference_id, idempotency_key, notes, created_by)
         VALUES ($1, $2, $3, 'purchase', $4, $5, 'grn', $6, $7, 'GRN posted', $8)`,
        [req.user.companyId, locationId, item.id, quantity, stock.rows[0].quantity_on_hand, grnId, `grn-${grnId}-${item.id}`, req.user.id]
      );

      if (purchaseOrderId) {
        await client.query(
          `UPDATE purchase_order_items
           SET quantity_received = LEAST(quantity_ordered, quantity_received + $3)
           WHERE purchase_order_id = $1 AND item_id = $2`,
          [purchaseOrderId, item.id, quantity]
        );
      }
    }

    if (purchaseOrderId) {
      await client.query(
        `UPDATE purchase_orders
         SET status = CASE
           WHEN NOT EXISTS (
             SELECT 1 FROM purchase_order_items
             WHERE purchase_order_id = $1 AND quantity_received < quantity_ordered
           ) THEN 'received'
           ELSE 'partially_received'
         END,
         updated_at = NOW()
         WHERE id = $1 AND company_id = $2`,
        [purchaseOrderId, req.user.companyId]
      );
    }

    const result = await client.query(
      `UPDATE goods_receipts
       SET grn_number = $2
       WHERE id = $1
       RETURNING *`,
      [grnId, docNumber("GRN", grnId)]
    );

    await client.query("COMMIT");
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(400).json({ message: error.message || "Failed to post GRN." });
  } finally {
    client.release();
  }
});

router.post("/stock-transfers", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { fromLocationId, toLocationId, notes, items = [] } = req.body;

  if (!fromLocationId || !toLocationId || String(fromLocationId) === String(toLocationId) || !items.length) {
    return res.status(400).json({ message: "Source, destination, and transfer items are required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const draft = await client.query(
      `INSERT INTO stock_transfers (company_id, from_location_id, to_location_id, transfer_number, notes, created_by)
       VALUES ($1, $2, $3, 'PENDING', $4, $5)
       RETURNING id`,
      [req.user.companyId, fromLocationId, toLocationId, notes || null, req.user.id]
    );
    const transferId = draft.rows[0].id;

    for (const line of items) {
      const item = await getItem(client, req.user.companyId, line.itemId);
      if (!item) throw new Error("Selected item was not found.");
      const quantity = Number(line.quantity);
      await ensureBranchStock(client, req.user.companyId, fromLocationId, item.id);
      await ensureBranchStock(client, req.user.companyId, toLocationId, item.id);

      const source = await client.query(
        `UPDATE item_branch_stock
         SET quantity_on_hand = quantity_on_hand - $4,
             updated_at = NOW()
         WHERE company_id = $1 AND location_id = $2 AND item_id = $3 AND quantity_on_hand >= $4
         RETURNING quantity_on_hand`,
        [req.user.companyId, fromLocationId, item.id, quantity]
      );
      if (!source.rows[0]) throw new Error(`Not enough stock to transfer ${item.name}.`);

      const destination = await client.query(
        `UPDATE item_branch_stock
         SET quantity_on_hand = quantity_on_hand + $4,
             updated_at = NOW()
         WHERE company_id = $1 AND location_id = $2 AND item_id = $3
         RETURNING quantity_on_hand`,
        [req.user.companyId, toLocationId, item.id, quantity]
      );

      await client.query(
        `INSERT INTO stock_transfer_items (stock_transfer_id, item_id, item_name, sku, quantity)
         VALUES ($1, $2, $3, $4, $5)`,
        [transferId, item.id, item.name, item.sku, quantity]
      );
      await client.query(
        `INSERT INTO stock_ledger (company_id, location_id, item_id, movement_type, quantity_delta, balance_after, reference_type, reference_id, idempotency_key, notes, created_by)
         VALUES ($1, $2, $3, 'transfer_out', $4, $5, 'stock_transfer', $6, $7, 'Transfer out', $8),
                ($1, $9, $3, 'transfer_in', $10, $11, 'stock_transfer', $6, $12, 'Transfer in', $8)`,
        [
          req.user.companyId,
          fromLocationId,
          item.id,
          -quantity,
          source.rows[0].quantity_on_hand,
          transferId,
          `transfer-out-${transferId}-${item.id}`,
          req.user.id,
          toLocationId,
          quantity,
          destination.rows[0].quantity_on_hand,
          `transfer-in-${transferId}-${item.id}`,
        ]
      );
    }

    const result = await client.query(
      `UPDATE stock_transfers SET transfer_number = $2 WHERE id = $1 RETURNING *`,
      [transferId, docNumber("TRF", transferId)]
    );
    await client.query("COMMIT");
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(400).json({ message: error.message || "Failed to post stock transfer." });
  } finally {
    client.release();
  }
});

router.post("/stock-adjustments", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { locationId, reason, items = [] } = req.body;

  if (!locationId || !reason || !items.length) {
    return res.status(400).json({ message: "Branch, reason, and adjustment items are required." });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const draft = await client.query(
      `INSERT INTO stock_adjustments (company_id, location_id, adjustment_number, reason, created_by)
       VALUES ($1, $2, 'PENDING', $3, $4)
       RETURNING id`,
      [req.user.companyId, locationId, reason, req.user.id]
    );
    const adjustmentId = draft.rows[0].id;

    for (const line of items) {
      const item = await getItem(client, req.user.companyId, line.itemId);
      if (!item) throw new Error("Selected item was not found.");
      const delta = Number(line.quantityDelta);
      await ensureBranchStock(client, req.user.companyId, locationId, item.id);

      const stock = await client.query(
        `UPDATE item_branch_stock
         SET quantity_on_hand = quantity_on_hand + $4,
             updated_at = NOW()
         WHERE company_id = $1 AND location_id = $2 AND item_id = $3 AND quantity_on_hand + $4 >= 0
         RETURNING quantity_on_hand`,
        [req.user.companyId, locationId, item.id, delta]
      );
      if (!stock.rows[0]) throw new Error(`Adjustment would make ${item.name} stock negative.`);

      await client.query(
        `INSERT INTO stock_adjustment_items (stock_adjustment_id, item_id, item_name, sku, quantity_delta)
         VALUES ($1, $2, $3, $4, $5)`,
        [adjustmentId, item.id, item.name, item.sku, delta]
      );
      await client.query(
        `INSERT INTO stock_ledger (company_id, location_id, item_id, movement_type, quantity_delta, balance_after, reference_type, reference_id, idempotency_key, notes, created_by)
         VALUES ($1, $2, $3, 'adjustment', $4, $5, 'stock_adjustment', $6, $7, $8, $9)`,
        [req.user.companyId, locationId, item.id, delta, stock.rows[0].quantity_on_hand, adjustmentId, `adjustment-${adjustmentId}-${item.id}`, reason, req.user.id]
      );
    }

    const result = await client.query(
      `UPDATE stock_adjustments SET adjustment_number = $2 WHERE id = $1 RETURNING *`,
      [adjustmentId, docNumber("ADJ", adjustmentId)]
    );
    await client.query("COMMIT");
    res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    res.status(400).json({ message: error.message || "Failed to post stock adjustment." });
  } finally {
    client.release();
  }
});

export default router;
