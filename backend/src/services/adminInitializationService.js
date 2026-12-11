// Validates, hashes, and transactionally creates the first ADMIN account.
import bcrypt from "bcryptjs";
import pool from "../config/db.js";
import { validateRegistration } from "../validators/registerValidation.js";

const SALT_ROUNDS = 12;
// Keep this key pair stable so all initializer processes acquire the same lock.
const ADMIN_LOCK_NAMESPACE = 20261211;
const ADMIN_LOCK_ID = 1;

export class AdminAlreadyInitializedError extends Error {
  constructor() {
    super("An ADMIN account already exists");
    this.name = "AdminAlreadyInitializedError";
  }
}

export class AdminEmailAlreadyExistsError extends Error {
  constructor() {
    super("The admin email already belongs to an existing account");
    this.name = "AdminEmailAlreadyExistsError";
  }
}

export class InvalidAdminCredentialsError extends Error {
  constructor(message) {
    super(message);
    this.name = "InvalidAdminCredentialsError";
  }
}

export async function initializeFirstAdmin(credentials) {
  const { data, error } = validateRegistration(credentials);
  if (error) {
    throw new InvalidAdminCredentialsError(error);
  }

  const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    // Serialize bootstrap attempts so concurrent processes cannot create two admins.
    await client.query("SELECT pg_advisory_xact_lock($1, $2)", [
      ADMIN_LOCK_NAMESPACE,
      ADMIN_LOCK_ID,
    ]);

    const existingAdmin = await client.query(
      "SELECT id FROM users WHERE role = $1 LIMIT 1",
      ["ADMIN"],
    );
    if (existingAdmin.rows.length > 0) {
      throw new AdminAlreadyInitializedError();
    }

    const existingUser = await client.query(
      "SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1",
      [data.email],
    );
    if (existingUser.rows.length > 0) {
      throw new AdminEmailAlreadyExistsError();
    }

    const result = await client.query(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, email, role`,
      [data.name, data.email, passwordHash, "ADMIN"],
    );

    if (!result.rows[0]) {
      throw new Error("Admin initialization returned no user");
    }

    await client.query("COMMIT");
    transactionStarted = false;
    return result.rows[0];
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }

    if (error.code === "23505" && error.constraint === "unique_users_email") {
      throw new AdminEmailAlreadyExistsError();
    }

    throw error;
  } finally {
    client.release();
  }
}
