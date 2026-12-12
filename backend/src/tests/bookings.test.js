// Tests booking authorization, capacity checks, and user-scoped booking history.
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import jwt from "jsonwebtoken";
import request from "supertest";
import pool from "../config/db.js";
import app from "../app.js";

vi.mock("../config/db.js", () => ({
  default: {
    query: vi.fn(),
    connect: vi.fn(),
  },
}));

const JWT_SECRET = "test-only-jwt-secret";

function token(role = "USER") {
  return jwt.sign({ userId: 7, role }, JWT_SECRET, { expiresIn: "1h" });
}

function authenticateAs(role) {
  pool.query.mockResolvedValueOnce({
    rows: [{ id: 7, email: `${role.toLowerCase()}@example.com`, role }],
  });
  return `Bearer ${token(role)}`;
}

function createBookingClient(eventOverrides = {}) {
  const client = {
    query: vi.fn(),
    release: vi.fn(),
  };
  client.query
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({
      rows: [
        {
          id: 3,
          ticket_price: "10.00",
          capacity: 20,
          tickets_sold: 0,
          starts_at: "2030-07-01T10:00:00.000Z",
          is_published: true,
          is_available: true,
          ...eventOverrides,
        },
      ],
    })
    .mockResolvedValueOnce({
      rows: [
        {
          id: 10,
          user_id: 7,
          event_id: 3,
          quantity: 2,
          unit_price: "10.00",
          total_price: "20.00",
        },
      ],
    })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [] });
  pool.connect.mockResolvedValueOnce(client);
  return client;
}

describe("booking routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("allows an authenticated USER to book tickets for themselves", async () => {
    const authorization = authenticateAs("USER");
    const client = createBookingClient();

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 2 });

    expect(response.status).toBe(201);
    expect(response.body.booking.user_id).toBe(7);
    expect(client.query.mock.calls[1][0]).toMatch(/FOR UPDATE/i);
    const [insertSql, values] = client.query.mock.calls[2];
    expect(insertSql).toMatch(/INSERT INTO bookings/i);
    expect(insertSql).toMatch(/VALUES\s*\(\$1/i);
    expect(values[0]).toBe(7);
    expect(client.query.mock.calls[3][0]).toMatch(
      /tickets_sold\s*=\s*tickets_sold\s*\+\s*\$1/i,
    );
    expect(client.query).toHaveBeenLastCalledWith("COMMIT");
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("does not accept a client-supplied userId when creating a booking", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 2, userId: 8 });

    expect(response.status).toBe(400);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("does not allow an ADMIN to use USER-only booking operations", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 1 });

    expect(response.status).toBe(403);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("rejects bookings without authentication", async () => {
    const response = await request(app)
      .post("/api/bookings")
      .send({ eventId: 3, quantity: 1 });

    expect(response.status).toBe(401);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("rejects invalid booking data", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 0 });

    expect(response.status).toBe(400);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("rejects event IDs outside the PostgreSQL BIGINT range", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: "9223372036854775808", quantity: 1 });

    expect(response.status).toBe(400);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("prevents bookings when event capacity would be exceeded", async () => {
    const authorization = authenticateAs("USER");
    const client = createBookingClient({ capacity: 2, tickets_sold: 1 });
    client.query.mockReset();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 3,
            ticket_price: "10.00",
            capacity: 2,
            tickets_sold: 1,
            starts_at: "2030-07-01T10:00:00.000Z",
            is_published: true,
            is_available: true,
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 2 });

    expect(response.status).toBe(409);
    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
  });

  it("prevents bookings when an admin has disabled availability", async () => {
    const authorization = authenticateAs("USER");
    const client = createBookingClient({ is_available: false });

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 1 });

    expect(response.status).toBe(409);
    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
  });

  it("returns only the authenticated user's booking history", async () => {
    const authorization = authenticateAs("USER");
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 10, user_id: 7, event_id: 3, quantity: 2 }],
    });

    const response = await request(app)
      .get("/api/bookings/me?userId=8")
      .set("Authorization", authorization);

    expect(response.status).toBe(200);
    expect(response.body.bookings).toEqual([
      { id: 10, user_id: 7, event_id: 3, quantity: 2 },
    ]);
    expect(pool.query.mock.calls[1][0]).toMatch(/WHERE b\.user_id\s*=\s*\$1/i);
    expect(pool.query.mock.calls[1][1]).toEqual([7]);
  });

  it("rejects booking history requests without authentication", async () => {
    const response = await request(app).get("/api/bookings/me");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("does not allow an ADMIN to access USER-only booking history", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", authorization);

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });
});
