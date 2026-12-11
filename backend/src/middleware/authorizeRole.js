// Creates reusable middleware that permits access only to selected user roles.
const VALID_ROLES = new Set(["USER", "ADMIN"]);

export default function authorizeRole(...allowedRoles) {
  if (allowedRoles.length === 0) {
    throw new TypeError("authorizeRole requires at least one role");
  }

  for (const role of allowedRoles) {
    if (!VALID_ROLES.has(role)) {
      throw new TypeError(`Invalid role: ${role}`);
    }
  }

  const allowedRoleSet = new Set(allowedRoles);

  return function roleAuthorization(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!VALID_ROLES.has(req.user.role) || !allowedRoleSet.has(req.user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }

    return next();
  };
}
