import dotenv from "dotenv";
import app from "./app.js";
import { pool } from "./db.js";
import { bootstrapAdminUser, ensureSchemaCompatibility } from "./services/bootstrap.js";

dotenv.config();

const port = process.env.PORT || 4000;

async function startServer() {
  try {
    await pool.query("SELECT 1");
    await ensureSchemaCompatibility();
    await bootstrapAdminUser();

    app.listen(port, () => {
      console.log(`Backend running on http://localhost:${port}`);
    });
  } catch (error) {
    console.error("Failed to start backend:", error.message);
    process.exit(1);
  }
}

startServer();
