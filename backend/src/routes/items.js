import express from "express";
import { pool, query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";
import { validateItemMaster } from "../services/validation.js";

const router = express.Router();

router.use(authenticateToken);

function requestIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  return typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : req.ip || null;
}

function duplicateMessage(error) {
  if (error.code !== "23505") return null;
  if (error.constraint?.includes("sku")) return "Item code/SKU already exists.";
  if (error.constraint?.includes("barcode")) return "Barcode already exists.";
  if (error.constraint?.includes("item_code")) return "Item code already exists.";
  return "Duplicate item value.";
}

router.get("/", async (req, res) => {
  const {
    search = "",
    status,
    category,
    page = 1,
    limit = 25,
    sortBy = "id",
    sortDirection = "desc",
  } = req.query;
  const pageNumber = Math.max(Number(page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const offset = (pageNumber - 1) * pageSize;
  const allowedSort = {
    id: "id",
    name: "name",
    sku: "sku",
    category: "category",
    price: "price",
    stock: "stock_quantity",
  };
  const sortColumn = allowedSort[sortBy] || "id";
  const direction = String(sortDirection).toLowerCase() === "asc" ? "ASC" : "DESC";
  const params = [req.user.companyId];
  const where = ["company_id = $1", "is_deleted = FALSE"];

  if (search) {
    params.push(`%${search}%`);
    where.push(`(name ILIKE $${params.length} OR sku ILIKE $${params.length} OR item_code ILIKE $${params.length} OR barcode ILIKE $${params.length} OR gtin ILIKE $${params.length})`);
  }

  if (status) {
    params.push(status);
    where.push(`status = $${params.length}`);
  }

  if (category) {
    params.push(category);
    where.push(`category = $${params.length}`);
  }

  params.push(pageSize, offset);
  const result = await query(
    `SELECT id, item_code, name, sku, barcode, gtin, category, brand, unit, description,
            purchase_price, price, wholesale_price, currency, tax_rate, discount_allowed,
            stock_quantity, opening_stock, reorder_level, batch_number, expiry_date,
            default_supplier_id, image_url, status, created_at, updated_at
     FROM items
     WHERE ${where.join(" AND ")}
     ORDER BY ${sortColumn} ${direction}
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM items WHERE ${where.join(" AND ")}`,
    params.slice(0, -2)
  );

  return res.json({ data: result.rows, page: pageNumber, limit: pageSize, total: countResult.rows[0].total });
});

router.post("/", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const errors = validateItemMaster(req.body, {
    allowBelowCost: ["owner", "admin"].includes(req.user.role),
  });

  if (errors.length) {
    return res.status(400).json({ message: errors[0], errors });
  }

  const {
    itemCode,
    sku,
    barcode,
    gtin,
    name,
    category,
    brand,
    unit,
    description,
    purchasePrice = 0,
    sellingPrice,
    price,
    wholesalePrice = 0,
    currency,
    taxRate = 0,
    discountAllowed = true,
    openingStock,
    stockQuantity,
    currentStock,
    reorderLevel = 5,
    batchNumber,
    expiryDate,
    defaultSupplierId,
    imageUrl,
    status = "active",
  } = req.body;

  const normalizedCode = itemCode || sku;
  const normalizedPrice = Number(sellingPrice ?? price);
  const normalizedStock = Number(currentStock ?? stockQuantity ?? openingStock ?? 0);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO items (
         company_id, location_id, item_code, name, sku, barcode, gtin, category, brand, unit,
         description, purchase_price, price, wholesale_price, currency, tax_rate,
         discount_allowed, stock_quantity, opening_stock, reorder_level, batch_number,
         expiry_date, default_supplier_id, image_url, status, created_by, created_ip
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
               $11, $12, $13, $14, $15, $16,
               $17, $18, $19, $20, $21,
               $22, $23, $24, $25, $26, $27)
       RETURNING *`,
      [
        req.user.companyId,
        req.user.branchId || null,
        normalizedCode,
        name,
        normalizedCode,
        barcode || gtin || null,
        gtin || null,
        category,
        brand || null,
        unit,
        description || null,
        Number(purchasePrice || 0),
        normalizedPrice,
        Number(wholesalePrice || 0),
        currency || req.user.currency || "AED",
        Number(taxRate || 0),
        Boolean(discountAllowed),
        normalizedStock,
        Number(openingStock ?? normalizedStock),
        Number(reorderLevel || 0),
        batchNumber || null,
        expiryDate || null,
        defaultSupplierId || null,
        imageUrl || null,
        status,
        req.user.id,
        requestIp(req),
      ]
    );

    if (req.user.branchId && normalizedStock >= 0) {
      await client.query(
        `INSERT INTO item_branch_stock (company_id, location_id, item_id, quantity_on_hand, reorder_level)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (company_id, location_id, item_id)
         DO UPDATE SET quantity_on_hand = EXCLUDED.quantity_on_hand,
                       reorder_level = EXCLUDED.reorder_level,
                       updated_at = NOW()`,
        [req.user.companyId, req.user.branchId, result.rows[0].id, normalizedStock, Number(reorderLevel || 0)]
      );

      if (normalizedStock > 0) {
        await client.query(
          `INSERT INTO stock_ledger (company_id, location_id, item_id, movement_type, quantity_delta, balance_after, reference_type, reference_id, idempotency_key, notes, created_by)
           VALUES ($1, $2, $3, 'purchase', $4, $4, 'item_master', $5, $6, 'Opening stock from item master', $7)
           ON CONFLICT DO NOTHING`,
          [
            req.user.companyId,
            req.user.branchId,
            result.rows[0].id,
            normalizedStock,
            result.rows[0].id,
            `item-master-opening-${result.rows[0].id}`,
            req.user.id,
          ]
        );
      }
    }

    await client.query("COMMIT");

    return res.status(201).json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    const message = duplicateMessage(error);
    if (message) return res.status(409).json({ message });
    throw error;
  } finally {
    client.release();
  }
});

router.put("/:id", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { id } = req.params;
  const current = await query(
    "SELECT * FROM items WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE",
    [id, req.user.companyId]
  );

  if (!current.rows[0]) {
    return res.status(404).json({ message: "Item not found." });
  }

  const merged = { ...current.rows[0], ...req.body };
  const errors = validateItemMaster(
    {
      ...merged,
      itemCode: req.body.itemCode ?? current.rows[0].item_code,
      purchasePrice: req.body.purchasePrice ?? current.rows[0].purchase_price,
      sellingPrice: req.body.sellingPrice ?? req.body.price ?? current.rows[0].price,
      stockQuantity: req.body.currentStock ?? req.body.stockQuantity ?? current.rows[0].stock_quantity,
    },
    { allowBelowCost: ["owner", "admin"].includes(req.user.role) }
  );

  if (errors.length) {
    return res.status(400).json({ message: errors[0], errors });
  }

  const itemCode = req.body.itemCode ?? req.body.sku;
  const sellingPrice = req.body.sellingPrice ?? req.body.price;
  const stock = req.body.currentStock ?? req.body.stockQuantity;

  try {
    const result = await query(
      `UPDATE items
       SET item_code = COALESCE($2, item_code),
           sku = COALESCE($2, sku),
           barcode = COALESCE($3, barcode),
           gtin = COALESCE($4, gtin),
           name = COALESCE($5, name),
           category = COALESCE($6, category),
           brand = COALESCE($7, brand),
           unit = COALESCE($8, unit),
           description = COALESCE($9, description),
           purchase_price = COALESCE($10, purchase_price),
           price = COALESCE($11, price),
           wholesale_price = COALESCE($12, wholesale_price),
           currency = COALESCE($13, currency),
           tax_rate = COALESCE($14, tax_rate),
           discount_allowed = COALESCE($15, discount_allowed),
           stock_quantity = COALESCE($16, stock_quantity),
           reorder_level = COALESCE($17, reorder_level),
           batch_number = COALESCE($18, batch_number),
           expiry_date = COALESCE($19, expiry_date),
           default_supplier_id = COALESCE($20, default_supplier_id),
           image_url = COALESCE($21, image_url),
           status = COALESCE($22, status),
           updated_by = $23,
           updated_ip = $24,
           updated_at = NOW()
       WHERE id = $1 AND company_id = $25 AND is_deleted = FALSE
       RETURNING *`,
      [
        id,
        itemCode || null,
        req.body.barcode || null,
        req.body.gtin || null,
        req.body.name || null,
        req.body.category || null,
        req.body.brand || null,
        req.body.unit || null,
        req.body.description || null,
        req.body.purchasePrice ?? null,
        sellingPrice ?? null,
        req.body.wholesalePrice ?? null,
        req.body.currency || null,
        req.body.taxRate ?? null,
        req.body.discountAllowed ?? null,
        stock ?? null,
        req.body.reorderLevel ?? null,
        req.body.batchNumber || null,
        req.body.expiryDate || null,
        req.body.defaultSupplierId || null,
        req.body.imageUrl || null,
        req.body.status || null,
        req.user.id,
        requestIp(req),
        req.user.companyId,
      ]
    );

    return res.json(result.rows[0]);
  } catch (error) {
    const message = duplicateMessage(error);
    if (message) return res.status(409).json({ message });
    throw error;
  }
});

router.delete("/:id", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `UPDATE items
     SET is_deleted = TRUE,
         status = 'inactive',
         updated_by = $3,
         updated_ip = $4,
         updated_at = NOW()
     WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE
     RETURNING id`,
    [id, req.user.companyId, req.user.id, requestIp(req)]
  );

  if (!result.rows[0]) {
    return res.status(404).json({ message: "Item not found." });
  }

  return res.json({ message: "Item deleted successfully." });
});

router.patch("/:id/status", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { status } = req.body;
  if (!["active", "inactive"].includes(status)) {
    return res.status(400).json({ message: "Invalid status." });
  }

  const result = await query(
    `UPDATE items
     SET status = $3, updated_by = $4, updated_ip = $5, updated_at = NOW()
     WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE
     RETURNING *`,
    [req.params.id, req.user.companyId, status, req.user.id, requestIp(req)]
  );

  if (!result.rows[0]) return res.status(404).json({ message: "Item not found." });
  res.json(result.rows[0]);
});

export default router;
