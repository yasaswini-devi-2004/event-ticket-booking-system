// Tests public event browsing and ADMIN-only event management operations.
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
const eventData = {
  eventCode: "TEST-2030-001",
  title: "Test Event",
  category: "Music",
  description: "An event for testing",
  venue: "Main Hall",
  startsAt: "2030-07-01T10:00:00.000Z",
  endsAt: "2030-07-01T12:00:00.000Z",
  ticketPrice: 25.5,
  capacity: 100,
};
const eventRow = {
  id: 3,
  event_code: eventData.eventCode,
  title: eventData.title,
  category: eventData.category,
  description: eventData.description,
  venue: eventData.venue,
  starts_at: eventData.startsAt,
  ends_at: eventData.endsAt,
  ticket_price: "25.50",
  capacity: 100,
  tickets_sold: 0,
  is_published: true,
  is_available: true,
};
const manageableEventRow = {
  id: 8,
  title: "Unpublished Event",
  venue: "Studio Hall",
  starts_at: "2030-07-02T10:00:00.000Z",
  ends_at: "2030-07-02T12:00:00.000Z",
  ticket_price: "15.00",
  capacity: 80,
  tickets_sold: 12,
  is_published: false,
  is_available: false,
};

function token(role = "USER") {
  return jwt.sign({ userId: 7, role }, JWT_SECRET, { expiresIn: "1h" });
}

function authenticateAs(role) {
  pool.query.mockResolvedValueOnce({
    rows: [{ id: 7, email: `${role.toLowerCase()}@example.com`, role }],
  });
  return `Bearer ${token(role)}`;
}

describe("event routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("allows public browsing of published events", async () => {
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });

    const response = await request(app).get("/api/events");

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([eventRow]);
    expect(pool.query.mock.calls[0][0]).toMatch(/is_published\s*=\s*TRUE/i);
  });

  it("allows public viewing of published event details", async () => {
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });

    const response = await request(app).get("/api/events/3");

    expect(response.status).toBe(200);
    expect(response.body.event).toEqual(eventRow);
    expect(pool.query.mock.calls[0][0]).toMatch(/is_published\s*=\s*TRUE/i);
  });

  it("allows an ADMIN to list manageable events, including unpublished events", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [manageableEventRow] });

    const response = await request(app)
      .get("/api/events/admin")
      .set("Authorization", authorization);

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([manageableEventRow]);
    const listingQuery = pool.query.mock.calls[1][0];
    expect(listingQuery).toMatch(/deleted_at\s+IS NULL/i);
    expect(listingQuery).not.toMatch(/is_published\s*=\s*TRUE/i);
    expect(listingQuery).not.toMatch(/description|created_at|updated_at/i);
  });

  it("rejects admin event listing without authentication", async () => {
    const response = await request(app).get("/api/events/admin");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects admin event listing for a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .get("/api/events/admin")
      .set("Authorization", authorization);

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects event IDs outside the PostgreSQL BIGINT range", async () => {
    const response = await request(app).get(
      "/api/events/9223372036854775808",
    );

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("allows an ADMIN to create an event", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send(eventData);

    expect(response.status).toBe(201);
    expect(response.body.event).toEqual(eventRow);
    expect(pool.query.mock.calls[1][0]).toMatch(/INSERT INTO events/i);
    expect(pool.query.mock.calls[1][0]).toMatch(/\$1/);
    expect(pool.query.mock.calls[1][1]).toContain(eventData.eventCode);
    expect(pool.query.mock.calls[1][1]).toContain(eventData.category);
  });

  it("returns a clear conflict when an event code is already in use", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockRejectedValueOnce({
      code: "23505",
      constraint: "events_event_code_unique",
    });

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send(eventData);

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/event code already exists/i);
  });

  it("rejects categories outside the supported category list", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send({ ...eventData, category: "Miscellaneous" });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/category/i);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects event start times in the past", async () => {
    const authorization = authenticateAs("ADMIN");
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 60_000).toISOString();

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send({ ...eventData, startsAt, endsAt });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/startsAt.*future|past/i);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects event creation by a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send(eventData);

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects event creation without authentication", async () => {
    const response = await request(app).post("/api/events").send(eventData);

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("validates event data before inserting", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send({ ...eventData, capacity: 0 });

    expect(response.status).toBe(400);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("allows only ADMIN to update an event", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({
      rows: [{ ...eventRow, title: "Updated Event" }],
    });

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({ title: "Updated Event" });

    expect(response.status).toBe(200);
    expect(response.body.event.title).toBe("Updated Event");
  });

  it("rejects event updates by a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({ title: "Updated Event" });

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("allows only ADMIN to delete an event", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [{ id: 3 }] });

    const response = await request(app)
      .delete("/api/events/3")
      .set("Authorization", authorization);

    expect(response.status).toBe(204);
  });

  it("rejects event deletion by a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .delete("/api/events/3")
      .set("Authorization", authorization);

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("allows only ADMIN to manage event availability", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({
      rows: [{ ...eventRow, is_available: false }],
    });

    const response = await request(app)
      .patch("/api/events/3/availability")
      .set("Authorization", authorization)
      .send({ isAvailable: false });

    expect(response.status).toBe(200);
    expect(response.body.event.is_available).toBe(false);
  });

  it("rejects availability changes by a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .patch("/api/events/3/availability")
      .set("Authorization", authorization)
      .send({ isAvailable: false });

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });
});
