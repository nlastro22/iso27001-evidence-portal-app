import express from "express";
import cors from "cors";
import { mkdirSync } from "node:fs";
import "./db/database.js";

import authRoutes from "./routes/auth.routes.js";
import catalogRoutes from "./routes/catalog.routes.js";
import evidenceRoutes from "./routes/evidence.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import exportRoutes from "./routes/export.routes.js";

const PORT = 3000;

// Mapa za uploadane datoteke dokaza (napravi se ako ne postoji)
mkdirSync("uploads", { recursive: true });

const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/catalog", catalogRoutes);
app.use("/api/evidence", evidenceRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/export", exportRoutes);

app.listen(PORT, () => {
  console.log(`Backend radi na http://localhost:${PORT}`);
});
