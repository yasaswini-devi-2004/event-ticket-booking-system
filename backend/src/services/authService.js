// Implements user registration and password-based authentication against PostgreSQL.
import bcrypt from "bcryptjs";
import pool from "../config/db.js";

const SALT_ROUNDS = 12;

export class EmailAlreadyExistsError extends Error {
  constructor() {
    super("Email already registered");
    this.name = "EmailAlreadyExistsError";
  }
}

export async function registerUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await pool.query(
    "SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1",
    [normalizedEmail],
  );

  if (existingUser.rows.length > 0) {
    throw new EmailAlreadyExistsError();
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  try {
    const result = await pool.query(
      `INSERT INTO users (name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, role`,
      [name, normalizedEmail, passwordHash],
    );

    if (!result.rows[0]) {
      throw new Error("User registration returned no user");
    }

    return result.rows[0];
  } catch (error) {
    // The unique index also handles a duplicate created after the pre-insert lookup.
    if (error.code === "23505" && error.constraint === "unique_users_email") {
      throw new EmailAlreadyExistsError();
    }

    throw error;
  }
}

export async function authenticateUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const result = await pool.query(
    `SELECT id, name, email, password_hash, role
     FROM users
     WHERE LOWER(email) = $1
     LIMIT 1`,
    [normalizedEmail],
  );
  const user = result.rows[0];

  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}