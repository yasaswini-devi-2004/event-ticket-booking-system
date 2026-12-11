import {
  csrfTokenMatches,
  getCookieValue,
} from "../security/authCookies.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export default function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const usesCookieAuthentication =
    req.authMethod === "cookie" || getCookieValue(req, "access_token");
  if (!usesCookieAuthentication) {
    return next();
  }

  const csrfCookie = getCookieValue(req, "csrf_token");
  const csrfHeader = req.get("X-CSRF-Token");
  if (!csrfTokenMatches(csrfCookie, csrfHeader)) {
    return res.status(403).json({ message: "CSRF validation failed" });
  }

  return next();
}
