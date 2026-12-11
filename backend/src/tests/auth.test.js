
// Tests registration and login routes, including validation and safe responses.
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import request from "supertest";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import pool from "../config/db.js";
import app from "../app.js";

vi.mock("../config/db.js", () => ({
  default: {
    query: vi.fn(),
  },
}));

function getCookieValue(response, name) {
  const cookie = response.headers["set-cookie"]?.find((value) =>
    value.startsWith(`${name}=`),
  );
  return cookie?.split(";")[0].slice(name.length + 1);
}

describe("POST /api/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("registers a user and returns only public user fields", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            name: "Test User",
            email: "test@example.com",
            role: "USER",
          },
        ],
      });

    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "  Test@Example.com ",
        password: "Password@123",
      });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      message: "Registration successful",
      user: {
        id: 1,
        name: "Test User",
        email: "test@example.com",
        role: "USER",
      },
    });
    expect(response.body.user).not.toHaveProperty("password");
    expect(response.body.user).not.toHaveProperty("password_hash");
    expect(pool.query).toHaveBeenCalledTimes(2);

    const [insertSql, insertValues] = pool.query.mock.calls[1];
    expect(insertSql).toMatch(
      /INSERT INTO users\s*\(name,\s*email,\s*password_hash\)/i,
    );
    expect(insertSql).toMatch(/VALUES\s*\(\$1,\s*\$2,\s*\$3\)/i);
    expect(insertValues[1]).toBe("test@example.com");
    expect(insertValues[2]).not.toBe("Password@123");
    await expect(bcrypt.compare("Password@123", insertValues[2])).resolves.toBe(
      true,
    );
  });

  it.each([
    ["name", { email: "test@example.com", password: "Password@123" }],
    ["email", { name: "Test User", password: "Password@123" }],
    ["password", { name: "Test User", email: "test@example.com" }],
  ])("rejects registration with a missing %s", async (_field, payload) => {
    const response = await request(app)
      .post("/api/auth/register")
      .send(payload);

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects an invalid email", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "invalid-email",
        password: "Password@123",
      });

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects a password shorter than 8 characters", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "short@example.com",
        password: "123",
      });

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it.each([
    ["an uppercase letter", "password123"],
    ["a lowercase letter", "PASSWORD123"],
    ["a number", "PasswordOnly"],
  ])("rejects a password without %s", async (_requirement, password) => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "password-policy@example.com",
        password,
      });

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("returns 409 when the normalized email already exists", async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 1 }] });

    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: " TEST@example.com ",
        password: "Password@123",
      });

    expect(response.status).toBe(409);
    expect(pool.query).toHaveBeenCalledTimes(1);
    expect(pool.query.mock.calls[0][1]).toEqual(["test@example.com"]);
  });

  it("does not allow public registration to assign the ADMIN role", async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            name: "Test User",
            email: "test@example.com",
            role: "USER",
          },
        ],
      });

    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "test@example.com",
        password: "Password@123",
        role: "ADMIN",
      });

    const [insertSql, insertValues] = pool.query.mock.calls[1];
    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe("USER");
    expect(insertSql).not.toMatch(/INSERT INTO users\s*\([^)]*\brole\b/i);
    expect(insertValues).not.toContain("ADMIN");
  });

  it("returns 500 for an unexpected database error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    pool.query.mockRejectedValueOnce(new Error("database unavailable"));

    const response = await request(app)
      .post("/api/auth/register")
      .send({
        name: "Test User",
        email: "test@example.com",
        password: "Password@123",
      });

    expect(response.status).toBe(500);
    expect(response.body).not.toHaveProperty("error", "database unavailable");
  });
});

describe("POST /api/auth/login", () => {
  const password = "Password@123";
  let user;

  beforeAll(async () => {
    user = {
      id: 1,
      name: "Test User",
      email: "test@example.com",
      password_hash: await bcrypt.hash(password, 4),
      role: "USER",
    };
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("JWT_SECRET", "test-only-jwt-secret");
    vi.stubEnv("JWT_EXPIRES_IN", "1h");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("authenticates a user and returns a JWT with safe user details", async () => {
    pool.query.mockResolvedValueOnce({ rows: [user] });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "  TEST@Example.com ", password });

    expect(response.status).toBe(200);
    expect(response.body.message).toBe("Login successful");
    expect(response.body).not.toHaveProperty("token");
    expect(getCookieValue(response, "access_token")).toEqual(expect.any(String));
    expect(getCookieValue(response, "csrf_token")).toEqual(expect.any(String));
    expect(response.body.user).toEqual({
      id: 1,
      name: "Test User",
      email: "test@example.com",
      role: "USER",
    });
    expect(response.body.user).not.toHaveProperty("password_hash");
  });

  it("sets the JWT in an HttpOnly, SameSite cookie", async () => {
    pool.query.mockResolvedValueOnce({ rows: [user] });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password });

    const accessCookie = response.headers["set-cookie"].find((cookie) =>
      cookie.startsWith("access_token="),
    );
    expect(accessCookie).toMatch(/HttpOnly/i);
    expect(accessCookie).toMatch(/SameSite=Lax/i);
    expect(accessCookie).toMatch(/Path=\//i);
    expect(response.body).not.toHaveProperty("token");

    const [query, values] = pool.query.mock.calls[0];
    expect(query).toMatch(/SELECT[\s\S]*FROM users/i);
    expect(query).toMatch(/LOWER\(email\)\s*=\s*\$1/i);
    expect(values).toEqual(["test@example.com"]);
  });

  it("rejects an incorrect password with a generic 401 response", async () => {
    pool.query.mockResolvedValueOnce({ rows: [user] });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "test@example.com", password: "WrongPassword" });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid email or password");
    expect(response.body).not.toHaveProperty("token");
  });

  it("marks the access cookie Secure in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    pool.query.mockResolvedValueOnce({ rows: [user] });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password });

    const accessCookie = response.headers["set-cookie"].find((cookie) =>
      cookie.startsWith("access_token="),
    );
    expect(accessCookie).toMatch(/Secure/i);
  });

  it("rejects a non-existent email with the same generic 401 response", async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "missing@example.com", password });

    expect(response.status).toBe(401);
    expect(response.body.message).toBe("Invalid email or password");
    expect(response.body).not.toHaveProperty("token");
  });

  it.each([
    ["email", { password }],
    ["password", { email: "test@example.com" }],
  ])("returns 400 when the %s is missing", async (_field, credentials) => {
    const response = await request(app)
      .post("/api/auth/login")
      .send(credentials);

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("returns 400 for an invalid email", async () => {
    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: "not-an-email", password });

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("includes userId and role in the signed JWT payload", async () => {
    pool.query.mockResolvedValueOnce({ rows: [user] });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password });

    const payload = jwt.verify(
      getCookieValue(response, "access_token"),
      "test-only-jwt-secret",
    );
    expect(payload.userId).toBe(user.id);
    expect(payload.role).toBe(user.role);
  });

  it("uses the JWT expiration configured in the environment", async () => {
    vi.stubEnv("JWT_EXPIRES_IN", "2h");
    pool.query.mockResolvedValueOnce({ rows: [user] });

    const response = await request(app)
      .post("/api/auth/login")
      .send({ email: user.email, password });

    const payload = jwt.verify(
      getCookieValue(response, "access_token"),
      "test-only-jwt-secret",
    );
    expect(payload.exp - payload.iat).toBe(2 * 60 * 60);
  });
});
