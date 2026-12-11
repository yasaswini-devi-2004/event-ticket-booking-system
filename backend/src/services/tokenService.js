// Signs access JWTs using the backend secret and configured expiration.
import jwt from "jsonwebtoken";

export function createAuthToken(user) {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not set. Add it to backend/.env.");
  }

  const expiresIn = process.env.JWT_EXPIRES_IN || "1h";

  return jwt.sign(
    { userId: user.id, role: user.role },
    secret,
    { expiresIn },
  );
}
