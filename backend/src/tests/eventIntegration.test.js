// Exercises the API against isolated PostgreSQL temporary tables when explicitly configured.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import pg from "pg";
import jwt from "jsonwebtoken";
import request from "supertest";
import pool from "../config/db.js";
import app from "../app.js";
import { createCsrfToken } from "../security/authCookies.js";
import { deletePoster } from "../services/posterStorage.js";

vi.mock("../config/db.js", () => ({
  default: { query: vi.fn(), connect: vi.fn() },
}));
vi.mock("../services/posterStorage.js", async (importOriginal) => ({
  ...(await importOriginal()),
  deletePoster: vi.fn(),
}));

const databaseUrl = process.env.TEST_DATABASE_URL;
const secret = "isolated-integration-test-secret";
const testId = randomUUID();
const poster = (id) => ({
  posterUrl: `https://res.cloudinary.com/test-cloud/image/upload/events/test-${testId}-${id}.jpg`,
  posterPublicId: `events/test-${testId}-${id}`,
});

describe.skipIf(!databaseUrl)("event and booking PostgreSQL integration", () => {
  let database;
  let connection;

  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", secret);
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test-cloud");
    database = new pg.Pool({ connectionString: databaseUrl });
    connection = await database.connect();
    await connection.query("BEGIN");
    await connection.query(`
      CREATE TEMP TABLE users (
        id bigint PRIMARY KEY, name text NOT NULL, email text NOT NULL, role text NOT NULL
      ) ON COMMIT DROP;
      CREATE TEMP TABLE events (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        event_code text NOT NULL, title text NOT NULL, category text NOT NULL,
        description text, venue text NOT NULL, starts_at timestamptz NOT NULL,
        ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
        ticket_price numeric(10,2) NOT NULL, capacity integer NOT NULL CHECK (capacity > 0),
        tickets_sold integer NOT NULL DEFAULT 0 CHECK (tickets_sold >= 0 AND tickets_sold <= capacity),
        is_published boolean NOT NULL DEFAULT false, is_available boolean NOT NULL DEFAULT true,
        poster_url text, poster_public_id text, deleted_at timestamptz,
        created_at timestamptz DEFAULT CURRENT_TIMESTAMP,
        updated_at timestamptz DEFAULT CURRENT_TIMESTAMP
      ) ON COMMIT DROP;
      CREATE UNIQUE INDEX events_event_code_unique ON events (lower(btrim(event_code)))
        WHERE deleted_at IS NULL;
      CREATE TEMP TABLE bookings (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users(id),
        event_id bigint NOT NULL REFERENCES events(id),
        quantity integer NOT NULL CHECK (quantity > 0), unit_price numeric(10,2) NOT NULL,
        total_price numeric(20,2) NOT NULL, status text NOT NULL DEFAULT 'CONFIRMED',
        created_at timestamptz DEFAULT CURRENT_TIMESTAMP
      ) ON COMMIT DROP;
      INSERT INTO users VALUES
        (1, 'Test Admin', 'admin@example.test', 'ADMIN'),
        (2, 'Test User', 'user@example.test', 'USER'),
        (3, 'Other User', 'other@example.test', 'USER');
    `);
    pool.query.mockImplementation((...args) => connection.query(...args));
    pool.connect.mockImplementation(async () => ({
      query: async (sql, params) => {
        if (sql === "BEGIN") return connection.query("SAVEPOINT api_operation");
        if (sql === "COMMIT") return connection.query("RELEASE SAVEPOINT api_operation");
        if (sql === "ROLLBACK") {
          await connection.query("ROLLBACK TO SAVEPOINT api_operation");
          return connection.query("RELEASE SAVEPOINT api_operation");
        }
        return connection.query(sql, params);
      },
      release: () => {},
    }));
    deletePoster.mockResolvedValue(undefined);
  }, 30000);

  afterAll(async () => {
    if (connection) {
      await connection.query("ROLLBACK");
      connection.release();
    }
    if (database) await database.end();
    vi.unstubAllEnvs();
  });

  it("persists, publishes, updates, archives and books events through the existing APIs", async () => {
    const token = (userId, role) => jwt.sign({ userId, role }, secret, { expiresIn: "1h" });
    const admin = `Bearer ${token(1, "ADMIN")}`;
    const user = `Bearer ${token(2, "USER")}`;
    const other = `Bearer ${token(3, "USER")}`;
    const event = {
      eventCode: "INTEGRATION-1",
      title: "Integration Event",
      description: "Original description",
      venue: "Test Venue",
      category: "Music",
      startsAt: "2099-01-01T10:00:00.000Z",
      endsAt: "2099-01-01T12:00:00.000Z",
      ticketPrice: 12.34,
      capacity: 3,
      isPublished: true,
      ...poster("first"),
    };

    expect((await request(app).get("/api/events").set("Authorization", user)).body.events).toEqual([]);
    expect((await request(app).post("/api/events").send(event)).status).toBe(401);
    expect((await request(app).post("/api/events").set("Authorization", user).send(event)).status).toBe(403);

    let response = await request(app).post("/api/events").set("Authorization", admin).send(event);
    expect(response.status).toBe(201);
    const eventId = response.body.event.id;
    const stored = await connection.query("SELECT * FROM events WHERE id = $1", [eventId]);
    expect(stored.rows[0]).toMatchObject({
      title: event.title,
      description: event.description,
      poster_url: event.posterUrl,
      tickets_sold: 0,
      is_published: true,
    });
    response = await request(app).get("/api/events").set("Authorization", user);
    expect(response.body.events).toHaveLength(1);
    expect(response.body.events[0].poster_url).toBe(event.posterUrl);
    response = await request(app).get("/api/events/search").set("Authorization", user)
      .query({ name: "integration", venue: "Test", category: "music", startDate: "2099-01-01",
        endDate: "2099-01-01", minPrice: "12", maxPrice: "13" });
    expect(response.status).toBe(200);
    expect(response.body.events).toHaveLength(1);
    response = await request(app).get("/api/events/search").set("Authorization", user)
      .query({ name: "%" });
    expect(response.body.events).toEqual([]);

    response = await request(app).put(`/api/events/${eventId}`).set("Authorization", admin)
      .send({ title: "Updated Event", ...poster("shared") });
    expect(response.status).toBe(200);
    expect(response.body.event).toMatchObject({
      id: eventId,
      title: "Updated Event",
      description: event.description,
      poster_url: poster("shared").posterUrl,
    });
    expect((await request(app).get(`/api/events/${eventId}`)).body.event.poster_url)
      .toBe(poster("shared").posterUrl);

    response = await request(app).post("/api/events").set("Authorization", admin)
      .send({ ...event, eventCode: "INTEGRATION-2", ...poster("shared") });
    expect(response.status).toBe(201);
    const secondEventId = response.body.event.id;
    await connection.query(
      "UPDATE events SET poster_public_id = NULL WHERE event_code = $1",
      ["INTEGRATION-2"],
    );
    deletePoster.mockClear();
    response = await request(app).patch(`/api/events/${eventId}`).set("Authorization", admin)
      .send(poster("last"));
    expect(response.status).toBe(200);
    expect(deletePoster).not.toHaveBeenCalledWith(poster("shared").posterPublicId);

    response = await request(app).post(`/api/events/${eventId}/add-seats`)
      .set("Authorization", admin).send({ seats: 2 });
    expect(response.body.event.capacity).toBe(5);
    const csrf = createCsrfToken();
    response = await request(app).post(`/api/events/${eventId}/book`)
      .set("Cookie", `access_token=${token(2, "USER")}; csrf_token=${csrf}`)
      .set("X-CSRF-Token", csrf).send({ tickets: 2 });
    expect(response.status).toBe(201);
    expect(response.body.booking.total_price).toBe("24.68");
    expect(response.body.booking.status).toBe("CONFIRMED");
    const bookingId = response.body.booking.id;
    expect((await request(app).get(`/api/events/${eventId}`)).body.event.tickets_sold).toBe(2);
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", other)).status)
      .toBe(404);
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", user)).status)
      .toBe(200);
    expect((await request(app).post(`/api/bookings/${bookingId}/cancel`).set("Authorization", user)).status)
      .toBe(409);
    expect((await request(app).get(`/api/events/${eventId}`)).body.event.tickets_sold).toBe(0);

    expect((await request(app).delete(`/api/events/${eventId}`).set("Authorization", admin)).status).toBe(204);
    expect((await request(app).get(`/api/events/${eventId}`)).status).toBe(404);
    response = await request(app).get("/api/bookings/me").set("Authorization", user);
    expect(response.body.bookings).toHaveLength(1);
    expect(response.body.bookings[0]).toMatchObject({
      event_id: eventId,
      status: "CANCELLED",
      poster_url: poster("last").posterUrl,
      can_view_event: false,
    });
    expect(deletePoster).not.toHaveBeenCalledWith(poster("last").posterPublicId);

    expect((await request(app).delete(`/api/events/${secondEventId}`).set("Authorization", admin)).status)
      .toBe(204);
    expect((await request(app).get("/api/events").set("Authorization", user)).body.events).toEqual([]);
    response = await request(app).post("/api/events").set("Authorization", admin)
      .send({
        ...event,
        eventCode: "INTEGRATION-3",
        posterUrl: undefined,
        posterPublicId: undefined,
      });
    expect(response.status).toBe(201);
    expect(response.body.event.poster_url).toBeNull();
    expect((await request(app).get("/api/events").set("Authorization", user)).body.events[0].poster_url).toBeNull();
  }, 30000);

  it("serializes concurrent poster-reference operations across database connections", async () => {
    const first = await database.connect();
    const second = await database.connect();
    const lockKey = `event-poster:events/test-${testId}-concurrent`;
    try {
      await first.query("BEGIN");
      await second.query("BEGIN");
      await first.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [lockKey]);
      const waiting = second.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [lockKey]);
      const state = await Promise.race([
        waiting.then(() => "acquired"),
        new Promise((resolve) => setTimeout(() => resolve("waiting"), 200)),
      ]);
      expect(state).toBe("waiting");
      await first.query("COMMIT");
      await waiting;
      await second.query("COMMIT");
    } finally {
      await first.query("ROLLBACK");
      await second.query("ROLLBACK");
      first.release();
      second.release();
    }
  }, 30000);
});
