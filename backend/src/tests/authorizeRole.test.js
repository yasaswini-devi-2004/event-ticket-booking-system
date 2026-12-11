// Tests role-based route access using the user's current database role.
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import pool from "../config/db.js";
import authenticateUser from "../middleware/authMiddleware.js";
import authorizeRole from "../middleware/authorizeRole.js";

vi.mock("../config/db.js", () => ({
  default: {
    query: vi.fn(),
  },
}));

const JWT_SECRET = "test-only-jwt-secret";

function createToken(role) {
  return jwt.sign({ userId: 7, role }, JWT_SECRET, { expiresIn: "1h" });
}

function createApp(...allowedRoles) {
  const app = express();
  app.get(
    "/protected",
    authenticateUser,
    authorizeRole(...allowedRoles),
    (req, res) => res.status(200).json({ user: req.user }),
  );
  return app;
}

describe("role authorization middleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("allows an ADMIN to access an admin route", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "admin@example.com", role: "ADMIN" }],
    });

    const response = await request(createApp("ADMIN"))
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("ADMIN")}`);

    expect(response.status).toBe(200);
    expect(response.body.user.role).toBe("ADMIN");
  });

  it("denies a USER access to an admin route", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "user@example.com", role: "USER" }],
    });

    const response = await request(createApp("ADMIN"))
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("USER")}`);

    expect(response.status).toBe(403);
  });

  it("allows an ADMIN to access an authenticated-user route", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "admin@example.com", role: "ADMIN" }],
    });

    const response = await request(createApp("USER", "ADMIN"))
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("ADMIN")}`);

    expect(response.status).toBe(200);
  });

  it("allows a USER to access an authenticated-user route", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "user@example.com", role: "USER" }],
    });

    const response = await request(createApp("USER", "ADMIN"))
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("USER")}`);

    expect(response.status).toBe(200);
  });

  it("returns 401 before authorization when the request is unauthenticated", async () => {
    const response = await request(createApp("ADMIN")).get("/protected");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("uses the current database role instead of the role in the JWT", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "user@example.com", role: "USER" }],
    });

    const response = await request(createApp("ADMIN"))
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("ADMIN")}`);

    expect(response.status).toBe(403);
  });

  it("rejects roles outside the supported USER and ADMIN roles", () => {
    expect(() => authorizeRole("SUPERADMIN")).toThrow(/invalid role/i);
    expect(() => authorizeRole()).toThrow(/at least one role/i);
  });

  it("denies access when the authenticated user's role is invalid", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "user@example.com", role: "SUPERADMIN" }],
    });

    const response = await request(createApp("ADMIN"))
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("USER")}`);

    expect(response.status).toBe(403);
  });
});
