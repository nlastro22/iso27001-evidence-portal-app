import { Router } from "express";
import db from "../db/database.js";

const router = Router();

router.get("/", (req, res) => {
  const requirements = db
    .prepare("SELECT * FROM requirements ORDER BY id")
    .all();
  res.json(requirements);
});

export default router;
