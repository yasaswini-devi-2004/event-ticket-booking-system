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
import { createCsrfToken } from "../security/authCookies.js";
import {
  deletePoster,
  PosterStorageConfigurationError,
  uploadPoster,
} from "../services/posterStorage.js";

vi.mock("../config/db.js", () => ({
  default: {
    query: vi.fn(),
    connect: vi.fn(),
  },
}));

vi.mock("../services/posterStorage.js", async (importOriginal) => ({
  ...(await importOriginal()),
  deletePoster: vi.fn(),
  uploadPoster: vi.fn(),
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
  poster_url: null,
  poster_public_id: null,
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

function mockPosterClient({ row, previousPosterId, references = [], error } = {}) {
  const client = {
    query: vi.fn(async (sql) => {
      if (/SELECT poster_public_id/i.test(sql)) {
        return { rows: previousPosterId ? [{ poster_public_id: previousPosterId }] : [] };
      }
      if (/WHERE poster_public_id/i.test(sql)) return { rows: references };
      if (/INSERT INTO events|UPDATE events/i.test(sql)) {
        if (error) throw error;
        return { rows: [row] };
      }
      return { rows: [] };
    }),
    release: vi.fn(),
  };
  pool.connect.mockResolvedValue(client);
  return client;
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

  it("requires authentication for the upcoming event listing", async () => {
    expect((await request(app).get("/api/events")).status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("lists only upcoming published events for authenticated users", async () => {
    const authorization = authenticateAs("USER");
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });

    const response = await request(app).get("/api/events").set("Authorization", authorization);

    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([eventRow]);
    expect(pool.query.mock.calls[1][0]).toMatch(/is_published\s*=\s*TRUE/i);
    expect(pool.query.mock.calls[1][0]).toMatch(/starts_at\s*>\s*statement_timestamp\(\)/i);
  });

  it("searches upcoming events with all supplied filters using parameterized values", async () => {
    const authorization = authenticateAs("USER");
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });
    const response = await request(app).get("/api/events/search")
      .set("Authorization", authorization)
      .query({ name: "test", venue: "Hall", category: "Music", startDate: "2099-01-01",
        endDate: "2099-12-31", minPrice: "5.00", maxPrice: "50.00" });
    expect(response.status).toBe(200);
    expect(response.body.events).toEqual([eventRow]);
    const [sql, values] = pool.query.mock.calls[1];
    expect(sql).toMatch(/starts_at\s*>\s*statement_timestamp\(\)/i);
    expect(sql).toMatch(/title\s+ILIKE/i);
    expect(sql).toMatch(/venue\s+ILIKE/i);
    expect(sql).toMatch(/category/i);
    expect(sql).toMatch(/ticket_price\s*>=/i);
    expect(sql).toMatch(/ticket_price\s*<=/i);
    expect(values).toHaveLength(7);
    expect(sql).not.toContain("Hall");
  });

  it.each([
    { startDate: "2099-02-30" },
    { startDate: "2099-03-01", endDate: "2099-02-01" },
    { minPrice: "-1" },
    { minPrice: "20", maxPrice: "10" },
    { name: ["one", "two"] },
  ])("rejects invalid search filters: %o", async (query) => {
    const authorization = authenticateAs("USER");
    const response = await request(app).get("/api/events/search").set("Authorization", authorization).query(query);
    expect(response.status).toBe(400);
    expect(response.body.message).toBeTruthy();
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("requires authentication for event search", async () => {
    expect((await request(app).get("/api/events/search")).status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("allows public viewing of published event details", async () => {
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });

    const response = await request(app).get("/api/events/3");

    expect(response.status).toBe(200);
    expect(response.body.event).toEqual(eventRow);
    expect(pool.query.mock.calls[0][0]).toMatch(/is_published\s*=\s*TRUE/i);
  });

  it("returns an uploaded poster URL from public event details", async () => {
    const posterEvent = {
      ...eventRow,
      poster_url: "https://res.cloudinary.com/demo/image/upload/events/poster.jpg",
      poster_public_id: "events/poster",
    };
    pool.query.mockResolvedValueOnce({ rows: [posterEvent] });

    const response = await request(app).get("/api/events/3");

    expect(response.status).toBe(200);
    expect(response.body.event.poster_url).toBe(posterEvent.poster_url);
    expect(response.body.event.poster_public_id).toBe(posterEvent.poster_public_id);
    expect(pool.query.mock.calls[0][0]).toMatch(/poster_url/i);
  });

  it("returns null poster fields for existing events without images", async () => {
    const authorization = authenticateAs("USER");
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });

    const response = await request(app).get("/api/events").set("Authorization", authorization);

    expect(response.status).toBe(200);
    expect(response.body.events[0]).toMatchObject({
      poster_url: null,
      poster_public_id: null,
    });
  });

  it("allows an ADMIN to update an event with PUT", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [{ ...eventRow, title: "Updated" }] });
    const response = await request(app).put("/api/events/3").set("Authorization", authorization)
      .send({ title: "Updated" });
    expect(response.status).toBe(200);
    expect(response.body.event.title).toBe("Updated");
    expect(pool.query.mock.calls.some(([sql]) => /UPDATE events/i.test(sql))).toBe(true);
  });

  it("does not allow a USER to update an event with PUT", async () => {
    const authorization = authenticateAs("USER");
    const response = await request(app).put("/api/events/3").set("Authorization", authorization)
      .send({ title: "Updated" });
    expect(response.status).toBe(403);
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
    expect(listingQuery).toMatch(/description/i);
    expect(listingQuery).not.toMatch(/created_at|updated_at/i);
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

  it("creates an event with an uploaded poster", async () => {
    const authorization = authenticateAs("ADMIN");
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    const posterEvent = {
      ...eventRow,
      poster_url: "https://res.cloudinary.com/demo/image/upload/events/poster.jpg",
      poster_public_id: "events/poster",
    };
    const client = mockPosterClient({ row: posterEvent });

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send({
        ...eventData,
        posterUrl: posterEvent.poster_url,
        posterPublicId: posterEvent.poster_public_id,
      });

    expect(response.status).toBe(201);
    expect(response.body.event).toMatchObject({
      poster_url: posterEvent.poster_url,
      poster_public_id: posterEvent.poster_public_id,
    });
    const insert = client.query.mock.calls.find(([sql]) => /INSERT INTO events/i.test(sql));
    expect(insert[0]).toMatch(/poster_url/i);
    expect(insert[1]).toContain(posterEvent.poster_url);
    expect(insert[1]).toContain(posterEvent.poster_public_id);
    expect(client.query).toHaveBeenCalledWith(
      expect.stringMatching(/pg_advisory_xact_lock/i),
      ["event-poster:events/poster"],
    );
  });

  it("uploads a supported poster image for an ADMIN", async () => {
    const authorization = authenticateAs("ADMIN");
    const uploadedPoster = {
      url: "https://res.cloudinary.com/demo/image/upload/events/poster.jpg",
      publicId: "events/poster",
    };
    uploadPoster.mockResolvedValueOnce(uploadedPoster);

    const response = await request(app)
      .post("/api/events/poster")
      .set("Authorization", authorization)
      .set("Content-Type", "image/jpeg")
      .send(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ poster: uploadedPoster });
    expect(uploadPoster).toHaveBeenCalledWith(
      expect.any(Buffer),
      "image/jpeg",
    );
  });

  it("reports missing Cloudinary configuration without returning a generic server error", async () => {
    const authorization = authenticateAs("ADMIN");
    uploadPoster.mockRejectedValueOnce(new PosterStorageConfigurationError());

    const response = await request(app)
      .post("/api/events/poster")
      .set("Authorization", authorization)
      .set("Content-Type", "image/jpeg")
      .send(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    expect(response.status).toBe(503);
    expect(response.body.message).toMatch(/configure CLOUDINARY_CLOUD_NAME/i);
  });

  it("rejects an unsupported poster file type", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .post("/api/events/poster")
      .set("Authorization", authorization)
      .set("Content-Type", "image/gif")
      .send(Buffer.from("GIF89a"));

    expect(response.status).toBe(415);
    expect(response.body.message).toMatch(/jpg.*jpeg.*png.*webp/i);
    expect(uploadPoster).not.toHaveBeenCalled();
  });

  it("rejects poster files larger than the upload limit", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .post("/api/events/poster")
      .set("Authorization", authorization)
      .set("Content-Type", "image/jpeg")
      .send(Buffer.alloc(5 * 1024 * 1024 + 1));

    expect(response.status).toBe(413);
    expect(response.body.message).toMatch(/5 MB/i);
    expect(uploadPoster).not.toHaveBeenCalled();
  });

  it("requires ADMIN authorization to upload poster images", async () => {
    const response = await request(app)
      .post("/api/events/poster")
      .set("Content-Type", "image/jpeg")
      .send(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    expect(response.status).toBe(401);
    expect(uploadPoster).not.toHaveBeenCalled();
  });

  it("rejects poster uploads by a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .post("/api/events/poster")
      .set("Authorization", authorization)
      .set("Content-Type", "image/jpeg")
      .send(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    expect(response.status).toBe(403);
    expect(uploadPoster).not.toHaveBeenCalled();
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

  it("returns a clear category error for a database category constraint violation", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockRejectedValueOnce({
      code: "23514",
      constraint: "events_category_valid",
    });

    const response = await request(app)
      .post("/api/events")
      .set("Authorization", authorization)
      .send(eventData);

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/category/i);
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

  it.each(["Skit", "Workshops"])(
    "allows the %s event category",
    async (category) => {
      const authorization = authenticateAs("ADMIN");
      pool.query.mockResolvedValueOnce({
        rows: [{ ...eventRow, category }],
      });

      const response = await request(app)
        .post("/api/events")
        .set("Authorization", authorization)
        .send({ ...eventData, category });

      expect(response.status).toBe(201);
      expect(response.body.event.category).toBe(category);
      expect(pool.query.mock.calls[1][1]).toContain(category);
    },
  );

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

  it("updates the full event form payload using valid database columns", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [eventRow] });

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send(eventData);

    expect(response.status).toBe(200);
    const updateQuery = pool.query.mock.calls[1][0];
    expect(updateQuery).toMatch(/event_code\s*=\s*\$2/i);
    expect(updateQuery).not.toMatch(/undefined\s*=/i);
    expect(pool.query.mock.calls[1][1][1]).toBe(eventData.eventCode);
  });

  it("replaces an event poster when updating an event", async () => {
    const authorization = authenticateAs("ADMIN");
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    const updatedEvent = {
      ...eventRow,
      poster_url: "https://res.cloudinary.com/demo/image/upload/events/new.jpg",
      poster_public_id: "events/new",
    };
    const client = mockPosterClient({
      row: updatedEvent,
      previousPosterId: "events/old",
    });
    deletePoster.mockResolvedValueOnce(undefined);

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({
        posterUrl: updatedEvent.poster_url,
        posterPublicId: updatedEvent.poster_public_id,
      });

    expect(response.status).toBe(200);
    expect(response.body.event.poster_url).toBe(updatedEvent.poster_url);
    expect(client.query.mock.calls.find(([sql]) => /UPDATE events/i.test(sql))[0])
      .toMatch(/poster_url\s*=/i);
    expect(deletePoster).toHaveBeenCalledWith("events/old");
  });

  it("does not delete a replaced poster still referenced by another event", async () => {
    const authorization = authenticateAs("ADMIN");
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    const updatedEvent = {
      ...eventRow,
      poster_url: "https://res.cloudinary.com/demo/image/upload/events/new.jpg",
      poster_public_id: "events/new",
    };
    mockPosterClient({
      row: updatedEvent,
      previousPosterId: "events/old",
      references: [{ id: 8 }],
    });

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({
        posterUrl: updatedEvent.poster_url,
        posterPublicId: updatedEvent.poster_public_id,
      });

    expect(response.status).toBe(200);
    expect(deletePoster).not.toHaveBeenCalled();
  });

  it("cleans up a replacement poster when the event update fails", async () => {
    const authorization = authenticateAs("ADMIN");
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "demo");
    mockPosterClient({
      previousPosterId: "events/old",
      error: {
        code: "23505",
        constraint: "events_event_code_unique",
      },
    });

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({
        posterUrl: "https://res.cloudinary.com/demo/image/upload/events/new.jpg",
        posterPublicId: "events/new",
      });

    expect(response.status).toBe(409);
    expect(deletePoster).toHaveBeenCalledWith("events/new");
  });

  it("validates event update fields before writing", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({ title: "   " });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/title/i);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects an event update with a start time in the past", async () => {
    const authorization = authenticateAs("ADMIN");
    const startsAt = new Date(Date.now() - 60_000).toISOString();

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({ startsAt });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/startsAt.*future|past/i);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects a capacity reduction below tickets already sold", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 3, tickets_sold: 12 }] });

    const response = await request(app)
      .patch("/api/events/3")
      .set("Authorization", authorization)
      .send({ capacity: 10 });

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/capacity cannot be lower than tickets already sold/i);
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
    const deleteQuery = pool.query.mock.calls[1][0];
    expect(deleteQuery).toMatch(/UPDATE events/i);
    expect(deleteQuery).toMatch(/deleted_at\s*=\s*CURRENT_TIMESTAMP/i);
    expect(deleteQuery).not.toMatch(/DELETE\s+FROM/i);
  });

  it("preserves events with booking references by using a soft delete", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [{ id: 3 }] });

    const response = await request(app)
      .delete("/api/events/3")
      .set("Authorization", authorization);

    expect(response.status).toBe(204);
    expect(pool.query).toHaveBeenCalledTimes(2);
    expect(pool.query.mock.calls[1][0]).toMatch(/is_published\s*=\s*FALSE/i);
    expect(pool.query.mock.calls[1][0]).toMatch(/is_available\s*=\s*FALSE/i);
    expect(pool.query.mock.calls[1][0]).not.toMatch(/DELETE\s+FROM\s+bookings/i);
  });

  it("returns not found when the event does not exist", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [] });

    const response = await request(app)
      .delete("/api/events/999")
      .set("Authorization", authorization);

    expect(response.status).toBe(404);
    expect(response.body.message).toMatch(/event not found/i);
  });

  it("rejects event deletion by a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .delete("/api/events/3")
      .set("Authorization", authorization);

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects event deletion without authentication", async () => {
    const response = await request(app).delete("/api/events/3");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("allows an ADMIN to add seats without changing tickets already sold", async () => {
    const authorization = authenticateAs("ADMIN");
    const updatedEvent = {
      ...eventRow,
      capacity: 150,
      tickets_sold: 23,
    };
    pool.query.mockResolvedValueOnce({ rows: [updatedEvent] });

    const response = await request(app)
      .post("/api/events/3/add-seats")
      .set("Authorization", authorization)
      .send({ seats: 50 });

    expect(response.status).toBe(200);
    expect(response.body.event).toEqual(updatedEvent);
    const [updateQuery, values] = pool.query.mock.calls[1];
    expect(updateQuery).toMatch(/capacity\s*=\s*capacity\s*\+\s*\$1/i);
    expect(updateQuery).not.toMatch(/tickets_sold\s*=/i);
    expect(values).toEqual([50, "3"]);
  });

  it("allows a cookie-authenticated ADMIN to add seats with a valid CSRF token", async () => {
    const accessToken = jwt.sign({ userId: 7 }, JWT_SECRET, {
      expiresIn: "1h",
    });
    const csrfToken = createCsrfToken();
    const updatedEvent = { ...eventRow, capacity: 150 };
    pool.query
      .mockResolvedValueOnce({
        rows: [{ id: 7, email: "admin@example.com", role: "ADMIN" }],
      })
      .mockResolvedValueOnce({ rows: [updatedEvent] });

    const response = await request(app)
      .post("/api/events/3/add-seats")
      .set("Cookie", `access_token=${accessToken}; csrf_token=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ seats: 50 });

    expect(response.status).toBe(200);
    expect(response.body.event.capacity).toBe(150);
    expect(pool.query).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["missing", {}],
    ["zero", { seats: 0 }],
    ["negative", { seats: -1 }],
    ["decimal", { seats: 1.5 }],
    ["string", { seats: "5" }],
    ["null", { seats: null }],
    ["outside the PostgreSQL INTEGER range", { seats: 2147483648 }],
    ["with extra fields", { seats: 5, capacity: 100 }],
  ])("rejects %s additional seats", async (_inputName, body) => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .post("/api/events/3/add-seats")
      .set("Authorization", authorization)
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/seats/i);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("returns not found when adding seats to a nonexistent event", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockResolvedValueOnce({ rows: [] });

    const response = await request(app)
      .post("/api/events/999/add-seats")
      .set("Authorization", authorization)
      .send({ seats: 50 });

    expect(response.status).toBe(404);
    expect(response.body.message).toMatch(/event not found/i);
  });

  it("rejects adding seats by a USER", async () => {
    const authorization = authenticateAs("USER");

    const response = await request(app)
      .post("/api/events/3/add-seats")
      .set("Authorization", authorization)
      .send({ seats: 50 });

    expect(response.status).toBe(403);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects adding seats without authentication", async () => {
    const response = await request(app)
      .post("/api/events/3/add-seats")
      .send({ seats: 50 });

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("rejects an invalid event ID when adding seats", async () => {
    const authorization = authenticateAs("ADMIN");

    const response = await request(app)
      .post("/api/events/not-an-id/add-seats")
      .set("Authorization", authorization)
      .send({ seats: 50 });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/event id/i);
    expect(pool.query).toHaveBeenCalledOnce();
  });

  it("rejects an addition that exceeds the PostgreSQL capacity limit", async () => {
    const authorization = authenticateAs("ADMIN");
    pool.query.mockRejectedValueOnce({ code: "22003" });

    const response = await request(app)
      .post("/api/events/3/add-seats")
      .set("Authorization", authorization)
      .send({ seats: 50 });

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/capacity limit/i);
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
