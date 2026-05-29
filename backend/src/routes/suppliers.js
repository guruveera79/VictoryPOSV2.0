import express from "express";
import { query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";
import { validateSupplierMaster } from "../services/validation.js";

const router = express.Router();

router.use(authenticateToken);
router.use(authorizeRoles("owner", "admin", "manager", "accountant"));

function requestIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  return typeof forwardedFor === "string" ? forwardedFor.split(",")[0].trim() : req.ip || null;
}

function duplicateMessage(error) {
  if (error.code !== "23505") return null;
  if (error.constraint?.includes("code")) return "Supplier code already exists.";
  if (error.constraint?.includes("name")) return "Supplier name already exists.";
  return "Duplicate supplier value.";
}

router.get("/", async (req, res) => {
  const { search = "", status, page = 1, limit = 25 } = req.query;
  const pageNumber = Math.max(Number(page) || 1, 1);
  const pageSize = Math.min(Math.max(Number(limit) || 25, 1), 100);
  const offset = (pageNumber - 1) * pageSize;
  const params = [req.user.companyId];
  const where = ["company_id = $1", "is_deleted = FALSE"];

  if (search) {
    params.push(`%${search}%`);
    where.push(`(name ILIKE $${params.length} OR supplier_code ILIKE $${params.length} OR phone ILIKE $${params.length} OR email ILIKE $${params.length})`);
  }
  if (status) {
    params.push(status);
    where.push(`status = $${params.length}`);
  }

  params.push(pageSize, offset);
  const result = await query(
    `SELECT id, supplier_code, name, contact_person, email, phone, tax_registration_number,
            address, city, country, credit_limit, payment_terms, opening_balance,
            current_balance, bank_name, bank_account_number, status, created_at, updated_at
     FROM suppliers
     WHERE ${where.join(" AND ")}
     ORDER BY id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  const countResult = await query(
    `SELECT COUNT(*)::int AS total FROM suppliers WHERE ${where.join(" AND ")}`,
    params.slice(0, -2)
  );
  res.json({ data: result.rows, page: pageNumber, limit: pageSize, total: countResult.rows[0].total });
});

router.post("/", async (req, res) => {
  const errors = validateSupplierMaster(req.body);
  if (errors.length) return res.status(400).json({ message: errors[0], errors });

  const {
    supplierCode,
    name,
    contactPerson,
    phone,
    email,
    taxRegistrationNumber,
    address,
    city,
    country,
    creditLimit = 0,
    paymentTerms,
    openingBalance = 0,
    currentBalance,
    bankName,
    bankAccountNumber,
    status = "active",
  } = req.body;

  try {
    const result = await query(
      `INSERT INTO suppliers (
         company_id, location_id, supplier_code, name, contact_person, phone, email,
         tax_registration_number, address, city, country, credit_limit, payment_terms,
         opening_balance, current_balance, bank_name, bank_account_number,
         status, created_by, created_ip
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7,
               $8, $9, $10, $11, $12, $13,
               $14, $15, $16, $17, $18, $19, $20)
       RETURNING *`,
      [
        req.user.companyId,
        req.user.branchId || null,
        supplierCode,
        name,
        contactPerson || null,
        phone || null,
        email || null,
        taxRegistrationNumber || null,
        address || null,
        city || null,
        country || null,
        Number(creditLimit || 0),
        paymentTerms || null,
        Number(openingBalance || 0),
        Number(currentBalance ?? openingBalance ?? 0),
        bankName || null,
        bankAccountNumber || null,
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

router.put("/:id", async (req, res) => {
  const existing = await query(
    "SELECT * FROM suppliers WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE",
    [req.params.id, req.user.companyId]
  );
  if (!existing.rows[0]) return res.status(404).json({ message: "Supplier not found." });

  const merged = {
    ...existing.rows[0],
    ...req.body,
    supplierCode: req.body.supplierCode ?? existing.rows[0].supplier_code,
    creditLimit: req.body.creditLimit ?? existing.rows[0].credit_limit,
  };
  const errors = validateSupplierMaster(merged);
  if (errors.length) return res.status(400).json({ message: errors[0], errors });

  try {
    const result = await query(
      `UPDATE suppliers
       SET supplier_code = COALESCE($2, supplier_code),
           name = COALESCE($3, name),
           contact_person = COALESCE($4, contact_person),
           phone = COALESCE($5, phone),
           email = COALESCE($6, email),
           tax_registration_number = COALESCE($7, tax_registration_number),
           address = COALESCE($8, address),
           city = COALESCE($9, city),
           country = COALESCE($10, country),
           credit_limit = COALESCE($11, credit_limit),
           payment_terms = COALESCE($12, payment_terms),
           opening_balance = COALESCE($13, opening_balance),
           current_balance = COALESCE($14, current_balance),
           bank_name = COALESCE($15, bank_name),
           bank_account_number = COALESCE($16, bank_account_number),
           status = COALESCE($17, status),
           updated_by = $18,
           updated_ip = $19,
           updated_at = NOW()
       WHERE id = $1 AND company_id = $20 AND is_deleted = FALSE
       RETURNING *`,
      [
        req.params.id,
        req.body.supplierCode || null,
        req.body.name || null,
        req.body.contactPerson || null,
        req.body.phone || null,
        req.body.email || null,
        req.body.taxRegistrationNumber || null,
        req.body.address || null,
        req.body.city || null,
        req.body.country || null,
        req.body.creditLimit ?? null,
        req.body.paymentTerms || null,
        req.body.openingBalance ?? null,
        req.body.currentBalance ?? null,
        req.body.bankName || null,
        req.body.bankAccountNumber || null,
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

router.delete("/:id", async (req, res) => {
  const result = await query(
    `UPDATE suppliers
     SET is_deleted = TRUE, status = 'inactive', updated_by = $3, updated_ip = $4, updated_at = NOW()
     WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE
     RETURNING id`,
    [req.params.id, req.user.companyId, req.user.id, requestIp(req)]
  );
  if (!result.rows[0]) return res.status(404).json({ message: "Supplier not found." });
  res.json({ message: "Supplier deleted successfully." });
});

router.patch("/:id/status", async (req, res) => {
  const { status } = req.body;
  if (!["active", "inactive"].includes(status)) return res.status(400).json({ message: "Invalid status." });
  const result = await query(
    `UPDATE suppliers
     SET status = $3, updated_by = $4, updated_ip = $5, updated_at = NOW()
     WHERE id = $1 AND company_id = $2 AND is_deleted = FALSE
     RETURNING *`,
    [req.params.id, req.user.companyId, status, req.user.id, requestIp(req)]
  );
  if (!result.rows[0]) return res.status(404).json({ message: "Supplier not found." });
  res.json(result.rows[0]);
});

export default router;
