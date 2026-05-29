import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

function getRequestIp(req) {
  const forwardedFor = req.headers["x-forwarded-for"];
  if (typeof forwardedFor === "string") {
    return forwardedFor.split(",")[0].trim();
  }

  return req.ip || null;
}

router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  const result = await query(
    `SELECT u.id, u.name, u.email, u.password_hash, cu.role, c.id AS company_id,
            c.name AS company_name, c.default_currency, c.default_language, c.country_code,
            l.id AS branch_id, l.name AS branch_name
     FROM users u
     JOIN company_users cu ON cu.user_id = u.id
     JOIN companies c ON c.id = cu.company_id
     LEFT JOIN user_branches ub ON ub.company_id = c.id AND ub.user_id = u.id AND ub.is_primary = TRUE
     LEFT JOIN locations l ON l.id = ub.location_id
     WHERE u.email = $1
     ORDER BY c.id ASC
     LIMIT 1`,
    [email.toLowerCase()]
  );

  const user = result.rows[0];
  if (!user) {
    await query(
      `INSERT INTO login_events (ip_address, user_agent, status, failure_reason)
       VALUES ($1, $2, 'failed', 'unknown_user')`,
      [getRequestIp(req), req.headers["user-agent"] || null]
    );
    return res.status(401).json({ message: "Invalid email or password." });
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches) {
    await query(
      `INSERT INTO login_events (company_id, user_id, location_id, ip_address, user_agent, status, failure_reason)
       VALUES ($1, $2, $3, $4, $5, 'failed', 'invalid_password')`,
      [user.company_id, user.id, user.branch_id || null, getRequestIp(req), req.headers["user-agent"] || null]
    );
    return res.status(401).json({ message: "Invalid email or password." });
  }

  await query(
    `INSERT INTO login_events (company_id, user_id, location_id, ip_address, user_agent, status)
     VALUES ($1, $2, $3, $4, $5, 'success')`,
    [user.company_id, user.id, user.branch_id || null, getRequestIp(req), req.headers["user-agent"] || null]
  );

  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      companyId: user.company_id,
      companyName: user.company_name,
      currency: user.default_currency,
      language: user.default_language,
      country: user.country_code,
      branchId: user.branch_id,
      branchName: user.branch_name,
    },
    process.env.JWT_SECRET,
    { expiresIn: "8h" }
  );

  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: user.company_id,
      companyName: user.company_name,
      currency: user.default_currency,
      language: user.default_language,
      country: user.country_code,
      branchId: user.branch_id,
      branchName: user.branch_name,
    },
  });
});

router.get("/me", authenticateToken, async (req, res) => {
  const result = await query(
    `SELECT u.id, u.name, u.email, cu.role, c.id AS "companyId", c.name AS "companyName",
            c.default_currency AS currency, c.default_language AS language,
            c.country_code AS country, l.id AS "branchId", l.name AS "branchName",
            u.created_at
     FROM users u
     JOIN company_users cu ON cu.user_id = u.id
     JOIN companies c ON c.id = cu.company_id
     LEFT JOIN user_branches ub ON ub.company_id = c.id AND ub.user_id = u.id AND ub.is_primary = TRUE
     LEFT JOIN locations l ON l.id = ub.location_id
     WHERE u.id = $1 AND c.id = $2`,
    [req.user.id, req.user.companyId]
  );

  return res.json(result.rows[0]);
});

export default router;
