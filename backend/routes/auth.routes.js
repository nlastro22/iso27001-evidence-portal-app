import { Router } from "express";
import db from "../db/database.js";
import { verifyPassword } from "../utils/password.js";

const router = Router();

router.post("/login", (req, res) => {
  const email = req.body?.email?.trim().toLowerCase();
  const password = req.body?.password;

  if (!email || !password) {
    return res.status(400).json({ message: "Upišite email i lozinku." });
  }

  const user = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.password_hash, r.name AS role
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.email = ?`,
    )
    .get(email);

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ message: "Pogrešan email ili lozinka." });
  }

  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  });
});

export default router;
