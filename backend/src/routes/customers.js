import express from "express";
import { query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";
import { validateCustomerMaster } from "../services/validation.js";

const router = express.Router();

router.use(authenticateToken);

function requestIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  return typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : req.ip || null;
}

function duplicateMessage(error) {
  if (error.code !== "23505") return null;
  if (error.constraint?.includes("phone")) return "Customer mobile number already exists.";
  if (error.constraint?.includes("code")) return "Customer code already exists.";
  return "Duplicate customer value.";
}

router.get("/", async (req, res) => {
  const { search = "", status, type, page = 1, limit = 25 } = req.query;
  const pageNumber = Math.max(Number(page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const offset = (pageNumber - 1) * pageSize;
  const params = [req.user.companyId];
  const where = ["company_id = $1", "is_deleted = FALSE"];

  if (search) {
    params.push(`%${search}%`);
    where.push(`(name ILIKE $${params.length} OR customer_code ILIKE $${params.length} OR phone ILIKE $${params.length} OR email ILIKE $${params.length})`);
  }
  if (status) {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  if (type) {
    params.push(type);
    where.push(`customer_type = $${params.length}`);
  }

  params.push(pageSize, offset);
  const result = await query(
    `SELECT id, customer_code, name, email, phone, segment, customer_type,
            tax_registration_number, address, city, country, credit_limit,
            opening_balance, balance, loyalty_points, discount_percentage,
            status, created_at, updated_at
     FROM customers
     WHERE ${where.join(" AND ")}
     ORDER BY id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM customers WHERE ${where.join(" AND ")}`,
    params.slice(0, -2)
  );

  res.json({ data: result.rows, page: pageNumber, limit: pageSize, total: countResult.rows[0].total });
});

router.post("/", authorizeRoles("owner", "admin", "manager", "cashier", "support"), async (req, res) => {
  const errors = validateCustomerMaster(req.body);
  if (errors.length) return res.status(400).json({ message: errors[0], errors });

  const {
    customerCode,
    name,
    email,
    phone,
    customerType = "Retail",
    taxRegistrationNumber,
    address,
    city,
    country,
    creditLimit = 0,
    openingBalance = 0,
    currentBalance,
    loyaltyPoints = 0,
    discountPercentage = 0,
    status = "active",
  } = req.body;

  try {
    const result = await query(
      `INSERT INTO customers (
         company_id, location_id, customer_code, name, email, phone, segment,
         customer_type, tax_registration_number, address, city, country,
         credit_limit, opening_balance, balance, loyalty_points, discount_percentage,
         status, created_by, created_ip
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7,
               $8, $9, $10, $11, $12,
               $13, $14, $15, $16, $17,
               $18, $19, $20)
       RETURNING *`,
      [
        req.user.companyId,
        req.user.branchId || null,
        customerCode,
        name,
        email || null,
        phone || null,
        customerType.toLowerCase(),
        customerType,
        taxRegistrationNumber || null,
        address || null,
        city || null,
        country || null,
        Number(creditLimit || 0),
        Number(openingBalance || 0),
        Number(currentBalance ?? openingBalance ?? 0),
        Number(loyaltyPoints || 0),
        Number(discountPercentage || 0),
        status,
        req.user.id,
        requestIp(req),
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    const message = duplicateMessage(error);
    if (message) return res.status(409).json({ message });
    throw error;
  }
});

router.put("/:id", authorizeRoles("owner", "admin", "manager", "support"), async (req, res) => {
  const existing = await query(
    "SELECT * FROM customers WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE",
    [req.params.id, req.user.companyId]
  );
  if (!existing.rows[0]) return res.status(404).json({ message: "Customer not found." });

  const merged = {
    ...existing.rows[0],
    ...req.body,
    customerCode: req.body.customerCode ?? existing.rows[0].customer_code,
    creditLimit: req.body.creditLimit ?? existing.rows[0].credit_limit,
    discountPercentage: req.body.discountPercentage ?? existing.rows[0].discount_percentage,
  };
  const errors = validateCustomerMaster(merged);
  if (errors.length) return res.status(400).json({ message: errors[0], errors });

  try {
    const result = await query(
      `UPDATE customers
       SET customer_code = COALESCE($2, customer_code),
           name = COALESCE($3, name),
           email = COALESCE($4, email),
           phone = COALESCE($5, phone),
           segment = COALESCE($6, segment),
           customer_type = COALESCE($7, customer_type),
           tax_registration_number = COALESCE($8, tax_registration_number),
           address = COALESCE($9, address),
           city = COALESCE($10, city),
           country = COALESCE($11, country),
           credit_limit = COALESCE($12, credit_limit),
           opening_balance = COALESCE($13, opening_balance),
           balance = COALESCE($14, balance),
           loyalty_points = COALESCE($15, loyalty_points),
           discount_percentage = COALESCE($16, discount_percentage),
           status = COALESCE($17, status),
           updated_by = $18,
           updated_ip = $19,
           updated_at = NOW()
       WHERE id = $1 AND company_id = $20 AND is_deleted = FALSE
       RETURNING *`,
      [
        req.params.id,
        req.body.customerCode || null,
        req.body.name || null,
        req.body.email || null,
        req.body.phone || null,
        req.body.customerType?.toLowerCase() || null,
        req.body.customerType || null,
        req.body.taxRegistrationNumber || null,
        req.body.address || null,
        req.body.city || null,
        req.body.country || null,
        req.body.creditLimit ?? null,
        req.body.openingBalance ?? null,
        req.body.currentBalance ?? null,
        req.body.loyaltyPoints ?? null,
        req.body.discountPercentage ?? null,
        req.body.status || null,
        req.user.id,
        requestIp(req),
        req.user.companyId,
      ]
    );
    res.json(result.rows[0]);
  } catch (error) {
    const message = duplicateMessage(error);
    if (message) return res.status(409).json({ message });
    throw error;
  }
});

router.delete("/:id", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const result = await query(
    `UPDATE customers
     SET is_deleted = TRUE, status = 'inactive', updated_by = $3, updated_ip = $4, updated_at = NOW()
     WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE
     RETURNING id`,
    [req.params.id, req.user.companyId, req.user.id, requestIp(req)]
  );
  if (!result.rows[0]) return res.status(404).json({ message: "Customer not found." });
  res.json({ message: "Customer deleted successfully." });
});

router.patch("/:id/status", authorizeRoles("owner", "admin", "manager", "support"), async (req, res) => {
  const { status } = req.body;
  if (!["active", "inactive"].includes(status)) return res.status(400).json({ message: "Invalid status." });

  const result = await query(
    `UPDATE customers
     SET status = $3, updated_by = $4, updated_ip = $5, updated_at = NOW()
     WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE
     RETURNING *`,
    [req.params.id, req.user.companyId, status, req.user.id, requestIp(req)]
  );
  if (!result.rows[0]) return res.status(404).json({ message: "Customer not found." });
  res.json(result.rows[0]);
});

export default router;
