import { Router } from "express";
import db from "../db/database.js";

const router = Router();

router.get("/", (req, res) => {
  res.json({ message: "auth radi" });
});

export default router;
