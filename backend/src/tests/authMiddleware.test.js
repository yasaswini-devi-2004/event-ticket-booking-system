// Tests JWT and cookie authentication, session lookup, and logout behavior.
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
import authApp from "../app.js";
import authMiddleware from "../middleware/authMiddleware.js";

vi.mock("../config/db.js", () => ({
  default: {
    query: vi.fn(),
  },
}));

const JWT_SECRET = "test-only-jwt-secret";

function createToken(payload = { userId: 1, role: "USER" }, options = {}) {
  return jwt.sign(payload, JWT_SECRET, options);
}

function createApp() {
  const app = express();
  app.get("/protected", authMiddleware, (req, res) => {
    res.status(200).json({ user: req.user });
  });
  return app;
}

describe("JWT authentication middleware", () => {
  const app = createApp();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("rejects requests without a token", async () => {
    const response = await request(app).get("/protected");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it.each(["Basic token", "Bearer", "Bearer token extra"])(
    "rejects a malformed authorization header: %s",
    async (authorization) => {
      const response = await request(app)
        .get("/protected")
        .set("Authorization", authorization);

      expect(response.status).toBe(401);
      expect(pool.query).not.toHaveBeenCalled();
    },
  );

  it("rejects an invalid token", async () => {
    const response = await request(app)
      .get("/protected")
      .set("Authorization", "Bearer invalid.token.value");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects an expired token", async () => {
    const expiredToken = createToken({
      userId: 1,
      role: "USER",
      exp: Math.floor(Date.now() / 1000) - 10,
    });

    const response = await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${expiredToken}`);

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects a valid token when its user no longer exists", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const response = await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(401);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringMatching(/SELECT id, name, email, role FROM users/i),
      [1],
    );
  });

  it("authenticates a valid token and attaches the current user", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          name: "Test User",
          email: "test@example.com",
          role: "USER",
        },
      ],
    });

    const response = await request(createApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      id: 1,
      name: "Test User",
      email: "test@example.com",
      role: "USER",
    });
  });

  it("authenticates requests using the HttpOnly access cookie", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          name: "Test User",
          email: "test@example.com",
          role: "USER",
        },
      ],
    });

    const response = await request(createApp())
      .get("/protected")
      .set("Cookie", `access_token=${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(1);
  });

  it("serves the current user through the session endpoint", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          name: "Test User",
          email: "test@example.com",
          role: "USER",
        },
      ],
    });

    const response = await request(authApp)
      .get("/api/auth/me")
      .set("Cookie", `access_token=${createToken()}`);

    expect(response.status).toBe(200);
    expect(response.body.user).toEqual({
      id: 1,
      name: "Test User",
      email: "test@example.com",
      role: "USER",
    });
  });

  it("clears authentication cookies on logout", async () => {
    const response = await request(authApp).post("/api/auth/logout");

    expect(response.status).toBe(204);
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^access_token=;.*Expires=.*HttpOnly/i),
        expect.stringMatching(/^csrf_token=;.*Expires=/i),
      ]),
    );
  });

  it("uses the current database role instead of the JWT role", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [
        {
          id: 1,
          name: "Admin User",
          email: "test@example.com",
          role: "ADMIN",
        },
      ],
    });

    const response = await request(app)
      .get("/protected")
      .set("Authorization", `Bearer ${createToken({ userId: 1, role: "USER" })}`);

    expect(response.status).toBe(200);
    expect(response.body.user.role).toBe("ADMIN");
  });
});
