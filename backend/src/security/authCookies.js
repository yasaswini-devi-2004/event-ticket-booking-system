// Creates and manages the HttpOnly access cookie and signed CSRF cookie.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ACCESS_COOKIE = "access_token";
const CSRF_COOKIE = "csrf_token";

function cookieOptions(httpOnly) {
  return {
    httpOnly,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
  };
}

export function getCookieValue(req, name) {
  const cookieHeader = req.headers.cookie;
  if (typeof cookieHeader !== "string") {
    return null;
  }

  for (const cookie of cookieHeader.split(";")) {
    const separator = cookie.indexOf("=");
    if (separator < 0 || cookie.slice(0, separator).trim() !== name) {
      continue;
    }

    try {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }

  return null;
}

export function createCsrfToken() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  // Sign a random nonce so the readable CSRF cookie can be verified without a server-side session.
  const nonce = randomBytes(32).toString("base64url");
  const signature = createHmac("sha256", secret).update(nonce).digest("base64url");
  return `${nonce}.${signature}`;
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string") {
    return false;
  }

  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  // timingSafeEqual requires equal-length buffers.
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

export function isValidCsrfToken(token) {
  if (typeof token !== "string") {
    return false;
  }

  const [nonce, signature, extra] = token.split(".");
  if (!nonce || !signature || extra !== undefined) {
    return false;
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return false;
  }

  const expected = createHmac("sha256", secret).update(nonce).digest("base64url");
  return safeEqual(signature, expected);
}

export function csrfTokenMatches(cookieToken, headerToken) {
  return safeEqual(cookieToken, headerToken) && isValidCsrfToken(headerToken);
}

export function setAuthCookies(res, accessToken) {
  // Keep the access token HttpOnly while allowing the client to echo the CSRF token in a header.
  res.cookie(ACCESS_COOKIE, accessToken, cookieOptions(true));
  res.cookie(CSRF_COOKIE, createCsrfToken(), cookieOptions(false));
}

export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, cookieOptions(true));
  res.clearCookie(CSRF_COOKIE, cookieOptions(false));
}
