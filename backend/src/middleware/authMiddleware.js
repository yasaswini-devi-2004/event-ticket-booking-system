// Verifies credentials and attaches the current database user to each request.
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import { getCookieValue } from "../security/authCookies.js";

function unauthorized(res) {
  return res.status(401).json({ message: "Unauthorized" });
}

export default async function authMiddleware(req, res, next) {
  const authorization = req.get("authorization");
  let token;
  let authMethod;

  if (authorization !== undefined) {
    const match =
      typeof authorization === "string"
        ? authorization.match(/^Bearer\s+([^\s]+)$/i)
        : null;
    if (!match) {
      return unauthorized(res);
    }
    token = match[1];
    authMethod = "bearer";
  } else {
    token = getCookieValue(req, "access_token");
    authMethod = "cookie";
    if (!token) {
      return unauthorized(res);
    }
  }

  let decodedToken;

  try {
    decodedToken = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return unauthorized(res);
  }

  const userId = decodedToken?.userId;
  if (
    (typeof userId !== "string" && typeof userId !== "number") ||
    userId === ""
  ) {
    return unauthorized(res);
  }

  let result;
  try {
    // Load the current role from the database so token claims cannot preserve revoked access.
    result = await pool.query(
      "SELECT id, name, email, role FROM users WHERE id = $1 LIMIT 1",
      [userId],
    );
  } catch (error) {
    console.error("Authentication user lookup failed:", error);
    return res.status(500).json({ message: "Internal server error" });
  }

  const user = result.rows[0];
  if (!user) {
    return unauthorized(res);
  }

  req.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
  req.authMethod = authMethod;

  return next();
}
