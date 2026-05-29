import express from "express";
import { query } from "../db.js";
import { authenticateToken } from "../middleware/auth.js";
import { authorizeRoles } from "../middleware/authorize.js";

const router = express.Router();

router.use(authenticateToken);

router.get("/", async (req, res) => {
  const result = await query(
    `SELECT l.id, l.name, l.channel, l.city, l.country_code, l.created_at,
            COUNT(r.id)::int AS register_count
     FROM locations l
     LEFT JOIN registers r ON r.location_id = l.id
     WHERE l.company_id = $1
     GROUP BY l.id
     ORDER BY l.id DESC`,
    [req.user.companyId]
  );

  res.json(result.rows);
});

router.post("/", authorizeRoles("owner", "admin", "manager"), async (req, res) => {
  const { name, channel = "store", city, countryCode = "AE", registerName, registerCode } = req.body;

  if (!name) {
    return res.status(400).json({ message: "Branch name is required." });
  }

  const branch = await query(
    `INSERT INTO locations (company_id, name, channel, city, country_code)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, name, channel, city, country_code, created_at`,
    [req.user.companyId, name, channel, city || null, countryCode]
  );

  if (registerName || registerCode) {
    const code =
      registerCode ||
      `${name.replace(/[^a-z0-9]/gi, "").slice(0, 12).toUpperCase() || "BRANCH"}-REG-1`;

    await query(
      `INSERT INTO registers (company_id, location_id, name, code)
       VALUES ($1, $2, $3, $4)`,
      [req.user.companyId, branch.rows[0].id, registerName || "Register 1", code]
    );
  }

  await query(
    `INSERT INTO audit_events (company_id, actor_user_id, action, entity_type, entity_id, metadata)
     VALUES ($1, $2, 'branch.created', 'location', $3, $4)`,
    [req.user.companyId, req.user.id, String(branch.rows[0].id), { name, channel, city, countryCode }]
  );

  res.status(201).json(branch.rows[0]);
});

export default router;
