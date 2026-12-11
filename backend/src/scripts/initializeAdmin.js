// Runs the one-time CLI workflow for creating the initial ADMIN account.
import pool from "../config/db.js";
import {
  AdminAlreadyInitializedError,
  AdminEmailAlreadyExistsError,
  InvalidAdminCredentialsError,
  initializeFirstAdmin,
} from "../services/adminInitializationService.js";

async function main() {
  try {
    const admin = await initializeFirstAdmin({
      name: process.env.ADMIN_NAME,
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    });

    console.log("Initial ADMIN account created successfully");
  } catch (error) {
    if (
      error instanceof AdminAlreadyInitializedError ||
      error instanceof AdminEmailAlreadyExistsError ||
      error instanceof InvalidAdminCredentialsError
    ) {
      console.error(error.message);
    } else {
      // Avoid logging unexpected error details that could contain sensitive configuration.
      console.error(
        "Admin initialization failed. Check Neon connectivity and configuration.",
      );
    }
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

main();
