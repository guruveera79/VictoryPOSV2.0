import express from "express";
import bcrypt from "bcryptjs";
import { query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();
const validRoles = ["owner", "admin", "manager", "cashier", "accountant", "support"];

router.use(authenticateToken, authorizeRoles("owner", "admin"));

router.get("/", async (req, res) => {
  const result = await query(
    `SELECT u.id, u.name, u.email, cu.role, l.id AS branch_id, l.name AS branch_name,
            u.created_at, u.updated_at
     FROM users u
     JOIN company_users cu ON cu.user_id = u.id
     LEFT JOIN user_branches ub ON ub.company_id = cu.company_id AND ub.user_id = u.id AND ub.is_primary = TRUE
     LEFT JOIN locations l ON l.id = ub.location_id
     WHERE cu.company_id = $1
     ORDER BY u.id DESC`,
    [req.user.companyId]
  );

  return res.json(result.rows);
});

router.post("/", async (req, res) => {
  const { name, email, password, role, branchId } = req.body;

  if (!name || !email || !password || !role) {
    return res.status(400).json({ message: "All user fields are required." });
  }

  if (!validRoles.includes(role)) {
    return res.status(400).json({ message: "Invalid role provided." });
  }

  const existing = await query("SELECT id FROM users WHERE email = $1", [
    email.toLowerCase(),
  ]);

  if (existing.rows[0]) {
    return res.status(409).json({ message: "User email already exists." });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const result = await query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, $4)
     RETURNING id, name, email, role, created_at, updated_at`,
    [name, email.toLowerCase(), passwordHash, role]
  );

  await query(
    `INSERT INTO company_users (company_id, user_id, role)
     VALUES ($1, $2, $3)`,
    [req.user.companyId, result.rows[0].id, role]
  );

  if (branchId) {
    const branch = await query(
      `SELECT id FROM locations WHERE id = $1 AND company_id = $2`,
      [branchId, req.user.companyId]
    );

    if (!branch.rows[0]) {
      return res.status(404).json({ message: "Branch not found for this company." });
    }

    await query(
      `INSERT INTO user_branches (company_id, user_id, location_id, is_primary)
       VALUES ($1, $2, $3, TRUE)`,
      [req.user.companyId, result.rows[0].id, branchId]
    );
  }

  return res.status(201).json(result.rows[0]);
});

router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { name, email, password, role, branchId } = req.body;

  const existingUser = await query(
    `SELECT u.id
     FROM users u
     JOIN company_users cu ON cu.user_id = u.id
     WHERE u.id = $1 AND cu.company_id = $2`,
    [id, req.user.companyId]
  );
  if (!existingUser.rows[0]) {
    return res.status(404).json({ message: "User not found." });
  }

  if (role && !validRoles.includes(role)) {
    return res.status(400).json({ message: "Invalid role provided." });
  }

  let passwordClause = "";
  const params = [id, name, email?.toLowerCase(), role];

  if (password) {
    const passwordHash = await bcrypt.hash(password, 10);
    params.push(passwordHash);
    passwordClause = ", password_hash = $5";
  }

  const result = await query(
    `UPDATE users
     SET name = COALESCE($2, name),
         email = COALESCE($3, email),
         role = COALESCE($4, role),
         updated_at = NOW()
         ${passwordClause}
     WHERE id = $1
     RETURNING id, name, email, role, created_at, updated_at`,
    params
  );

  if (role) {
    await query(
      `UPDATE company_users
       SET role = $3
       WHERE company_id = $1 AND user_id = $2`,
      [req.user.companyId, id, role]
    );
  }

  if (branchId !== undefined) {
    await query(
      `DELETE FROM user_branches
       WHERE company_id = $1 AND user_id = $2`,
      [req.user.companyId, id]
    );

    if (branchId) {
      const branch = await query(
        `SELECT id FROM locations WHERE id = $1 AND company_id = $2`,
        [branchId, req.user.companyId]
      );

      if (!branch.rows[0]) {
        return res.status(404).json({ message: "Branch not found for this company." });
      }

      await query(
        `INSERT INTO user_branches (company_id, user_id, location_id, is_primary)
         VALUES ($1, $2, $3, TRUE)`,
        [req.user.companyId, id, branchId]
      );
    }
  }

  return res.json(result.rows[0]);
});

router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  const membership = await query(
    `DELETE FROM company_users
     WHERE company_id = $1 AND user_id = $2
     RETURNING user_id`,
    [req.user.companyId, id]
  );

  await query(
    `DELETE FROM user_branches
     WHERE company_id = $1 AND user_id = $2`,
    [req.user.companyId, id]
  );

  if (!membership.rows[0]) {
    return res.status(404).json({ message: "User not found." });
  }

  await query(
    `DELETE FROM users
     WHERE id = $1
       AND NOT EXISTS (SELECT 1 FROM company_users WHERE user_id = $1)`,
    [id]
  );

  return res.json({ message: "User deleted successfully." });
});

export default router;
