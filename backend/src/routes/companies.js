import express from "express";
import jwt from "jsonwebtoken";
import { query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

router.use(authenticateToken);

function buildSession(user) {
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
    },
    process.env.JWT_SECRET,
    { expiresIn: "8h" }
  );

  return {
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
  };
}

router.get("/", async (req, res) => {
  const result = await query(
    `SELECT c.id, c.name, c.legal_name, c.country_code, c.default_currency,
            c.default_language, c.industry, c.subscription_plan, cu.role,
            c.created_at
     FROM companies c
     JOIN company_users cu ON cu.company_id = c.id
     WHERE cu.user_id = $1
     ORDER BY c.id ASC`,
    [req.user.id]
  );

  res.json(result.rows);
});

router.post("/", authorizeRoles("owner", "admin"), async (req, res) => {
  const {
    name,
    legalName,
    countryCode = "AE",
    defaultCurrency = "AED",
    defaultLanguage = "en",
    industry = "retail",
    subscriptionPlan = "growth",
  } = req.body;

  if (!name) {
    return res.status(400).json({ message: "Company name is required." });
  }

  const company = await query(
    `INSERT INTO companies (name, legal_name, country_code, default_currency, default_language, industry, subscription_plan)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, name, legal_name, country_code, default_currency, default_language, industry, subscription_plan, created_at`,
    [name, legalName || null, countryCode, defaultCurrency, defaultLanguage, industry, subscriptionPlan]
  );

  await query(
    `INSERT INTO company_users (company_id, user_id, role)
     VALUES ($1, $2, 'owner')`,
    [company.rows[0].id, req.user.id]
  );

  await query(
    `INSERT INTO locations (company_id, name, channel, city, country_code)
     VALUES ($1, 'Main Branch', 'store', NULL, $2)
     RETURNING id`,
    [company.rows[0].id, countryCode]
  );

  await query(
    `INSERT INTO audit_events (company_id, actor_user_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, 'company.created', 'company', $3, $4)`,
    [company.rows[0].id, req.user.id, String(company.rows[0].id), { name, industry, subscriptionPlan }]
  );

  res.status(201).json(company.rows[0]);
});

router.post("/:id/switch", async (req, res) => {
  const result = await query(
    `SELECT u.id, u.name, u.email, cu.role, c.id AS company_id,
            c.name AS company_name, c.default_currency, c.default_language, c.country_code,
            l.id AS branch_id, l.name AS branch_name
     FROM users u
     JOIN company_users cu ON cu.user_id = u.id
     JOIN companies c ON c.id = cu.company_id
     LEFT JOIN user_branches ub ON ub.company_id = c.id AND ub.user_id = u.id AND ub.is_primary = TRUE
     LEFT JOIN locations l ON l.id = ub.location_id
     WHERE u.id = $1 AND c.id = $2`,
    [req.user.id, req.params.id]
  );

  const membership = result.rows[0];
  if (!membership) {
    return res.status(404).json({ message: "Company membership not found." });
  }

  res.json(buildSession(membership));
});

export default router;
