// Configures the Neon PostgreSQL connection pool from backend environment settings.
import pg from "pg";
import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Resolve configuration relative to this file so startup is independent of the working directory.
dotenv.config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), "../../.env"),
});

const { Pool } = pg;
const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Add it to backend/.env.");
}

const pool = new Pool({
  connectionString,
  ssl: {
    rejectUnauthorized: true,
  },
});

export default pool;