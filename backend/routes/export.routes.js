import { Router } from "express";
import db from "../db/database.js";

const router = Router();

router.get("/", (req, res) => {
  res.json({ message: "export radi" });
});

export default router;
