// Validates and normalizes credentials before they reach the login service.
import { isValidEmail } from "./emailValidation.js";

export function validateLogin(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { data: null, error: "Email and password are required" };
  }

  const { email, password } = body;

  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    return { data: null, error: "Email and password are required" };
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (normalizedEmail.length > 255 || !isValidEmail(normalizedEmail)) {
    return { data: null, error: "A valid email address is required" };
  }

  return {
    data: { email: normalizedEmail, password },
    error: null,
  };
}
