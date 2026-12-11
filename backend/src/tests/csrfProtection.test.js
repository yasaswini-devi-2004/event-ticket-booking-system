// Tests CSRF checks for state-changing requests using cookie authentication.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";
import { createCsrfToken } from "../security/authCookies.js";
import csrfProtection from "../middleware/csrfProtection.js";

const JWT_SECRET = "test-only-jwt-secret";

function createApp() {
  const app = express();
  app.post(
    "/protected",
    (req, _res, next) => {
      req.authMethod = "cookie";
      next();
    },
    csrfProtection,
    (_req, res) => res.status(204).end(),
  );
  return app;
}

describe("CSRF protection for cookie-authenticated requests", () => {
  const app = createApp();

  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects a cookie-authenticated mutation without a CSRF token", async () => {
    const response = await request(app)
      .post("/protected")
      .set("Cookie", "access_token=present");

    expect(response.status).toBe(403);
  });

  it("allows a mutation with a valid signed double-submit CSRF token", async () => {
    const csrfToken = createCsrfToken();

    const response = await request(app)
      .post("/protected")
      .set("Cookie", `access_token=present; csrf_token=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken);

    expect(response.status).toBe(204);
  });

  it("rejects a mismatched CSRF header and cookie", async () => {
    const csrfToken = createCsrfToken();

    const response = await request(app)
      .post("/protected")
      .set("Cookie", `access_token=present; csrf_token=${csrfToken}`)
      .set("X-CSRF-Token", "attacker-value");

    expect(response.status).toBe(403);
  });
});
