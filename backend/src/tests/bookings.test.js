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
import { createCsrfToken } from "../security/authCookies.js";
import { cancelBooking, createBooking } from "../services/bookingService.js";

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
          starts_at: "2099-07-01T10:00:00.000Z",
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
          status: "CONFIRMED",
        },
      ],
    })
    .mockResolvedValueOnce({ rows: [] })
    .mockResolvedValueOnce({ rows: [] });
  pool.connect.mockResolvedValueOnce(client);
  return client;
}

function createCancellationClient({
  ownsBooking = true,
  startsAt = "2099-07-01T10:00:00.000Z",
  status = "CONFIRMED",
  inventoryRowCount = 1,
  statusUpdateFails = false,
} = {}) {
  const client = {
    release: vi.fn(),
    query: vi.fn(async (sql) => {
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") {
        return { rows: [] };
      }
      if (/SELECT event_id\s+FROM bookings/i.test(sql)) {
        return { rows: ownsBooking ? [{ event_id: "3" }] : [] };
      }
      if (/SELECT .*starts_at.*FROM events/is.test(sql)) {
        return { rows: [{ id: "3", starts_at: startsAt }] };
      }
      if (/SELECT .*quantity.*status.*FROM bookings/is.test(sql)) {
        return { rows: [{ id: "10", event_id: "3", quantity: 2, status }] };
      }
      if (/UPDATE events/i.test(sql)) {
        return { rowCount: inventoryRowCount, rows: inventoryRowCount ? [{ id: "3" }] : [] };
      }
      if (/UPDATE bookings/i.test(sql)) {
        if (statusUpdateFails) throw new Error("Cannot update status");
        return { rowCount: 1, rows: [{ id: "10", user_id: 7, event_id: "3", quantity: 2, status: "CANCELLED" }] };
      }
      throw new Error(`Unexpected query: ${sql}`);
    }),
  };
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
    expect(response.body.booking.status).toBe("CONFIRMED");
    expect(client.query.mock.calls[1][0]).toMatch(/FOR UPDATE/i);
    const [insertSql, values] = client.query.mock.calls[2];
    expect(insertSql).toMatch(/INSERT INTO bookings/i);
    expect(insertSql).toMatch(/VALUES\s*\(\$1/i);
    expect(insertSql).toMatch(/status/i);
    expect(insertSql).toMatch(/'CONFIRMED'/i);
    expect(values[0]).toBe(7);
    expect(client.query.mock.calls[3][0]).toMatch(
      /tickets_sold\s*=\s*tickets_sold\s*\+\s*\$1/i,
    );
    expect(client.query).toHaveBeenLastCalledWith("COMMIT");
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("allows bookings below the former gateway minimum", async () => {
    const client = createBookingClient({ ticket_price: "0.20" });
    await createBooking(7, { eventId: "3", quantity: 2 });
    expect(client.query.mock.calls[2][1]).toEqual([7, "3", 2, "0.20", "0.40"]);
    expect(client.query).toHaveBeenLastCalledWith("COMMIT");
  });

  it("books tickets through the event-specific route using the same locked inventory", async () => {
    const authorization = authenticateAs("USER");
    const client = createBookingClient();
    const response = await request(app).post("/api/events/3/book")
      .set("Authorization", authorization).send({ tickets: 2 });
    expect(response.status).toBe(201);
    expect(response.body.booking.status).toBe("CONFIRMED");
    expect(client.query.mock.calls[1][0]).toMatch(/FOR UPDATE/i);
    expect(client.query.mock.calls[2][1].slice(0, 3)).toEqual([7, "3", 2]);
    expect(client.query).toHaveBeenLastCalledWith("COMMIT");
  });

  it.each([{ tickets: 0 }, { tickets: 1.5 }, { tickets: 2, userId: 8 }])(
    "rejects invalid event-specific booking payloads: %o",
    async (body) => {
      const authorization = authenticateAs("USER");
      const response = await request(app).post("/api/events/3/book").set("Authorization", authorization).send(body);
      expect(response.status).toBe(400);
      expect(pool.connect).not.toHaveBeenCalled();
    },
  );

  it("protects the event-specific booking route", async () => {
    expect((await request(app).post("/api/events/3/book").send({ tickets: 1 })).status).toBe(401);
    const admin = authenticateAs("ADMIN");
    expect((await request(app).post("/api/events/3/book").set("Authorization", admin).send({ tickets: 1 })).status).toBe(403);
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

  it.each([0, -1, 1.5, "2", null, 2147483648])(
    "rejects invalid ticket quantity %s",
    async (quantity) => {
      const authorization = authenticateAs("USER");
      const response = await request(app)
        .post("/api/bookings")
        .set("Authorization", authorization)
        .send({ eventId: 3, quantity });

      expect(response.status).toBe(400);
      expect(pool.connect).not.toHaveBeenCalled();
    },
  );

  it("uses the current event price for the saved unit price and total", async () => {
    const authorization = authenticateAs("USER");
    const client = createBookingClient({ ticket_price: "10.25" });
    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 2 });

    expect(response.status).toBe(201);
    expect(client.query.mock.calls[2][1]).toEqual([7, "3", 2, "10.25", "20.50"]);
  });

  it("rejects client-supplied prices", async () => {
    const authorization = authenticateAs("USER");
    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 2, totalPrice: 1 });

    expect(response.status).toBe(400);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("requires a valid CSRF token for a cookie-authenticated booking", async () => {
    const accessToken = token();
    const csrfToken = createCsrfToken();
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "user@example.com", role: "USER" }],
    });

    const response = await request(app)
      .post("/api/bookings")
      .set("Cookie", `access_token=${accessToken}; csrf_token=${csrfToken}`)
      .send({ eventId: 3, quantity: 1 });

    expect(response.status).toBe(403);
    expect(pool.connect).not.toHaveBeenCalled();
  });

  it("accepts a cookie-authenticated booking with the matching CSRF token", async () => {
    const accessToken = token();
    const csrfToken = createCsrfToken();
    pool.query.mockResolvedValueOnce({
      rows: [{ id: 7, email: "user@example.com", role: "USER" }],
    });
    createBookingClient();

    const response = await request(app)
      .post("/api/bookings")
      .set("Cookie", `access_token=${accessToken}; csrf_token=${csrfToken}`)
      .set("X-CSRF-Token", csrfToken)
      .send({ eventId: 3, quantity: 2 });

    expect(response.status).toBe(201);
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
            starts_at: "2099-07-01T10:00:00.000Z",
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

  it.each([
    ["unpublished", { is_published: false }],
    ["already started", { starts_at: "2000-01-01T00:00:00.000Z" }],
  ])("rejects bookings for an %s event", async (_reason, overrides) => {
    const authorization = authenticateAs("USER");
    const client = createBookingClient(overrides);

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 1 });

    expect(response.status).toBe(409);
    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
  });

  it("rolls back if the booking insert fails", async () => {
    const authorization = authenticateAs("USER");
    const client = createBookingClient();
    client.query.mockReset();
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{
          id: 3, ticket_price: "10.00", capacity: 20, tickets_sold: 0,
          starts_at: "2099-07-01T10:00:00.000Z",
          is_published: true, is_available: true,
        }],
      })
      .mockRejectedValueOnce(new Error("Database unavailable"))
      .mockResolvedValueOnce({ rows: [] });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", authorization)
      .send({ eventId: 3, quantity: 1 });

    expect(response.status).toBe(500);
    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("serializes concurrent bookings for the last seats", async () => {
    let sold = 0;
    let lock = Promise.resolve();
    let releaseFirstInsert;
    let bothSelectionsStarted;
    const firstInsertWait = new Promise((resolve) => { releaseFirstInsert = resolve; });
    const selectionsStarted = new Promise((resolve) => { bothSelectionsStarted = resolve; });
    let selectionCount = 0;
    const clients = Array.from({ length: 2 }, () => {
      let releaseLock;
      let pendingQuantity = 0;
      return {
        release: vi.fn(),
        query: vi.fn(async (sql, params) => {
          if (sql === "BEGIN") return { rows: [] };
          if (/SELECT id, ticket_price/i.test(sql)) {
            expect(sql).toMatch(/FOR UPDATE/i);
            const previousLock = lock;
            lock = new Promise((resolve) => { releaseLock = resolve; });
            selectionCount += 1;
            if (selectionCount === 2) bothSelectionsStarted();
            await previousLock;
            return { rows: [{
              id: 3, ticket_price: "10.00", capacity: 2, tickets_sold: sold,
              starts_at: "2099-07-01T10:00:00.000Z",
              is_published: true, is_available: true,
            }] };
          }
          if (/INSERT INTO bookings/i.test(sql)) {
            await firstInsertWait;
            return { rows: [{ id: 10, quantity: params[2] }] };
          }
          if (/UPDATE events/i.test(sql)) {
            pendingQuantity = params[0];
            return { rows: [] };
          }
          if (sql === "COMMIT") sold += pendingQuantity;
          if (sql === "COMMIT" || sql === "ROLLBACK") {
            releaseLock();
            return { rows: [] };
          }
          throw new Error(`Unexpected query: ${sql}`);
        }),
      };
    });
    pool.connect.mockResolvedValueOnce(clients[0]).mockResolvedValueOnce(clients[1]);

    const results = Promise.allSettled([
      createBooking(7, { eventId: "3", quantity: 2 }),
      createBooking(8, { eventId: "3", quantity: 2 }),
    ]);
    await selectionsStarted;
    expect(sold).toBe(0);
    releaseFirstInsert();
    const [first, second] = await results;

    expect(first.status).toBe("fulfilled");
    expect(second.status).toBe("rejected");
    expect(second.reason.message).toMatch(/not enough tickets/i);
    expect(sold).toBe(2);
    expect(clients[1].query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(clients[0].release).toHaveBeenCalledOnce();
    expect(clients[1].release).toHaveBeenCalledOnce();
  });

  it("returns only the authenticated user's booking history", async () => {
    const authorization = authenticateAs("USER");
    pool.query.mockResolvedValueOnce({
      rows: [{
        id: 10, user_id: 7, event_id: 3, quantity: 2,
        status: "CANCELLED", category: "Music", poster_url: "https://example.test/poster.jpg",
        can_view_event: false,
      }],
    });

    const response = await request(app)
      .get("/api/bookings/me?userId=8")
      .set("Authorization", authorization);

    expect(response.status).toBe(200);
    expect(response.body.bookings).toEqual([
      {
        id: 10, user_id: 7, event_id: 3, quantity: 2,
        status: "CANCELLED", category: "Music", poster_url: "https://example.test/poster.jpg",
        can_view_event: false,
      },
    ]);
    const sql = pool.query.mock.calls[1][0];
    expect(sql).toMatch(/WHERE b\.user_id\s*=\s*\$1/i);
    expect(sql).toMatch(/b\.status/i);
    expect(sql).toMatch(/e\.category/i);
    expect(sql).toMatch(/e\.poster_url/i);
    expect(sql).toMatch(/e\.is_published\s+AND\s+e\.deleted_at\s+IS\s+NULL/i);
    expect(sql).not.toMatch(/WHERE[^;]*b\.status\s*=/i);
    expect(sql).not.toMatch(/WHERE[^;]*e\.deleted_at/i);
    expect(pool.query.mock.calls[1][1]).toEqual([7]);
  });

    it("cancels the owner's booking and restores its tickets in one transaction", async () => {
      const authorization = authenticateAs("USER");
      const client = createCancellationClient();
      const response = await request(app)
        .post("/api/bookings/10/cancel")
        .set("Authorization", authorization);

      expect(response.status).toBe(200);
      expect(response.body.booking.status).toBe("CANCELLED");
      expect(client.query.mock.calls[0][0]).toBe("BEGIN");
      const lookup = client.query.mock.calls.find(([sql]) => /SELECT event_id\s+FROM bookings/i.test(sql));
      expect(lookup[0]).toMatch(/user_id\s*=\s*\$2/i);
      expect(lookup[1]).toEqual(["10", 7]);
      const eventLock = client.query.mock.calls.find(([sql]) => /SELECT .*starts_at.*FROM events/is.test(sql));
      const bookingLock = client.query.mock.calls.find(([sql]) => /SELECT .*quantity.*status.*FROM bookings/is.test(sql));
      expect(eventLock[0]).toMatch(/FOR UPDATE/i);
      expect(bookingLock[0]).toMatch(/FOR UPDATE/i);
      expect(client.query.mock.calls.indexOf(eventLock)).toBeLessThan(client.query.mock.calls.indexOf(bookingLock));
      const restore = client.query.mock.calls.find(([sql]) => /UPDATE events/i.test(sql));
      expect(restore[0]).toMatch(/tickets_sold\s*=\s*tickets_sold\s*-\s*\$1/i);
      expect(restore[1]).toEqual([2, "3"]);
      expect(client.query).toHaveBeenLastCalledWith("COMMIT");
      expect(client.release).toHaveBeenCalledOnce();
    });

    it("does not allow a user to cancel another user's booking", async () => {
      const authorization = authenticateAs("USER");
      const client = createCancellationClient({ ownsBooking: false });
      const response = await request(app)
        .post("/api/bookings/10/cancel")
        .set("Authorization", authorization);

      expect(response.status).toBe(404);
      expect(client.query.mock.calls[1][1]).toEqual(["10", 7]);
      expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
      expect(client.query.mock.calls.some(([sql]) => /UPDATE events/i.test(sql))).toBe(false);
    });

    it.each([
      ["an already cancelled booking", { status: "CANCELLED" }],
      ["an event that has already started", { startsAt: "2000-01-01T00:00:00.000Z" }],
      ["an event with an invalid start time", { startsAt: "invalid" }],
    ])("rejects cancellation for %s without restoring seats", async (_reason, overrides) => {
      const authorization = authenticateAs("USER");
      const client = createCancellationClient(overrides);
      const response = await request(app)
        .post("/api/bookings/10/cancel")
        .set("Authorization", authorization);

      expect(response.status).toBe(409);
      expect(client.query.mock.calls.some(([sql]) => /UPDATE events/i.test(sql))).toBe(false);
      expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
    });

    it("rolls back cancellation if inventory cannot be restored", async () => {
      const authorization = authenticateAs("USER");
      const client = createCancellationClient({ inventoryRowCount: 0 });
      vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await request(app)
        .post("/api/bookings/10/cancel")
        .set("Authorization", authorization);

      expect(response.status).toBe(500);
      expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
      expect(client.query.mock.calls.some(([sql]) => /UPDATE bookings/i.test(sql))).toBe(false);
      expect(client.release).toHaveBeenCalledOnce();
    });

    it("rolls back restored inventory if the booking status update fails", async () => {
      const authorization = authenticateAs("USER");
      const client = createCancellationClient({ statusUpdateFails: true });
      vi.spyOn(console, "error").mockImplementation(() => {});
      const response = await request(app)
        .post("/api/bookings/10/cancel")
        .set("Authorization", authorization);

      expect(response.status).toBe(500);
      expect(client.query.mock.calls.some(([sql]) => /UPDATE events/i.test(sql))).toBe(true);
      expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
      expect(client.query.mock.calls.some(([sql]) => sql === "COMMIT")).toBe(false);
    });

    it("serializes simultaneous cancellations so seats are restored only once", async () => {
      let status = "CONFIRMED";
      let sold = 2;
      let eventLock = Promise.resolve();
      let continueFirst;
      let bothWaiting;
      let lockCount = 0;
      const firstUpdateWait = new Promise((resolve) => { continueFirst = resolve; });
      const bothLocksRequested = new Promise((resolve) => { bothWaiting = resolve; });
      const clients = Array.from({ length: 2 }, () => {
        let releaseLock;
        let pendingQuantity = 0;
        let pendingStatus = status;
        return {
          release: vi.fn(),
          query: vi.fn(async (sql, params) => {
            if (sql === "BEGIN") return { rows: [] };
            if (/SELECT event_id\s+FROM bookings/i.test(sql)) {
              return { rows: [{ event_id: "3" }] };
            }
            if (/SELECT .*starts_at.*FROM events/is.test(sql)) {
              expect(sql).toMatch(/FOR UPDATE/i);
              const previous = eventLock;
              eventLock = new Promise((resolve) => { releaseLock = resolve; });
              lockCount += 1;
              if (lockCount === 2) bothWaiting();
              await previous;
              return { rows: [{ id: "3", starts_at: "2099-07-01T10:00:00.000Z" }] };
            }
            if (/SELECT .*quantity.*status.*FROM bookings/is.test(sql)) {
              return { rows: [{ id: "10", event_id: "3", quantity: 2, status }] };
            }
            if (/UPDATE events/i.test(sql)) {
              await firstUpdateWait;
              pendingQuantity = params[0];
              return { rowCount: 1, rows: [{ id: "3" }] };
            }
            if (/UPDATE bookings/i.test(sql)) {
              pendingStatus = "CANCELLED";
              return { rowCount: 1, rows: [{ id: "10", status: pendingStatus }] };
            }
            if (sql === "COMMIT") {
              sold -= pendingQuantity;
              status = pendingStatus;
            }
            if (sql === "COMMIT" || sql === "ROLLBACK") {
              releaseLock();
              return { rows: [] };
            }
            throw new Error(`Unexpected query: ${sql}`);
          }),
        };
      });
      pool.connect.mockResolvedValueOnce(clients[0]).mockResolvedValueOnce(clients[1]);
      const results = Promise.allSettled([
        cancelBooking(7, "10"),
        cancelBooking(7, "10"),
      ]);
      await bothLocksRequested;
      expect(sold).toBe(2);
      continueFirst();
      const [first, second] = await results;

      expect(first.status).toBe("fulfilled");
      expect(second.status).toBe("rejected");
      expect(second.reason.message).toMatch(/already cancelled/i);
      expect(sold).toBe(0);
      expect(status).toBe("CANCELLED");
      expect(clients[1].query).toHaveBeenLastCalledWith("ROLLBACK");
    });

    it("requires authentication and USER authorization to cancel", async () => {
      const unauthenticated = await request(app).post("/api/bookings/10/cancel");
      expect(unauthenticated.status).toBe(401);
      const authorization = authenticateAs("ADMIN");
      const admin = await request(app).post("/api/bookings/10/cancel").set("Authorization", authorization);
      expect(admin.status).toBe(403);
      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("requires the CSRF token for a cookie-authenticated cancellation", async () => {
      const csrfToken = createCsrfToken();
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 7, email: "user@example.com", role: "USER" }],
      });
      const response = await request(app)
        .post("/api/bookings/10/cancel")
        .set("Cookie", `access_token=${token()}; csrf_token=${csrfToken}`);

      expect(response.status).toBe(403);
      expect(pool.connect).not.toHaveBeenCalled();
    });

    it("accepts a cookie-authenticated cancellation with a valid CSRF token", async () => {
      const csrfToken = createCsrfToken();
      pool.query.mockResolvedValueOnce({
        rows: [{ id: 7, email: "user@example.com", role: "USER" }],
      });
      createCancellationClient();
      const response = await request(app)
        .post("/api/bookings/10/cancel")
        .set("Cookie", `access_token=${token()}; csrf_token=${csrfToken}`)
        .set("X-CSRF-Token", csrfToken);

      expect(response.status).toBe(200);
      expect(response.body.booking.status).toBe("CANCELLED");
    });

    it.each(["invalid", "0", "9223372036854775808"])(
      "rejects an invalid cancellation booking ID %s",
      async (bookingId) => {
        const authorization = authenticateAs("USER");
        const response = await request(app)
          .post(`/api/bookings/${bookingId}/cancel`)
          .set("Authorization", authorization);
        expect(response.status).toBe(400);
        expect(pool.connect).not.toHaveBeenCalled();
      },
    );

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
