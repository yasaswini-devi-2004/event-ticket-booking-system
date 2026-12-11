// Performs a one-off database connectivity check and closes the pool afterward.
import pool from "./config/db.js";

async function testConnection() {
  try {
    const result = await pool.query("SELECT NOW()");
    console.log("Database connected successfully!");
    console.log(result.rows[0]);

  } catch (error) {
    console.error("Database connection failed:", error.message);

  } finally {
    await pool.end();
  }
}

testConnection();