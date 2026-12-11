import { isValidEmail } from "./emailValidation.js";

export function validateRegistration(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { data: null, error: "Name, email, and password are required" };
  }

  const { name, email, password } = body;

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    return { data: null, error: "Name, email, and password are required" };
  }

  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  if (normalizedName.length > 100) {
    return { data: null, error: "Name must be 100 characters or fewer" };
  }

  if (normalizedEmail.length > 255 || !isValidEmail(normalizedEmail)) {
    return { data: null, error: "A valid email address is required" };
  }

  if (password.length < 8) {
    return {
      data: null,
      error: "Password must be at least 8 characters long",
    };
  }

  return {
    data: {
      name: normalizedName,
      email: normalizedEmail,
      password,
    },
    error: null,
  };
}
