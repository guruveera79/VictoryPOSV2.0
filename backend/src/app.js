import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import itemRoutes from "./routes/items.js";
import invoiceRoutes from "./routes/invoices.js";
import customerRoutes from "./routes/customers.js";
import platformRoutes from "./routes/platform.js";
import posRoutes from "./routes/pos.js";
import branchRoutes from "./routes/branches.js";
import companyRoutes from "./routes/companies.js";
import procurementRoutes from "./routes/procurement.js";
import supplierRoutes from "./routes/suppliers.js";

dotenv.config();

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL,
  })
);
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/platform", platformRoutes);
app.use("/api/pos", posRoutes);
app.use("/api/branches", branchRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/procurement", procurementRoutes);
app.use("/api/suppliers", supplierRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ message: "Something went wrong on the server." });
});

export default app;
