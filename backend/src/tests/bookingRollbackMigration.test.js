import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import pg from "pg";
import { describe, expect, it } from "vitest";

const databaseUrl = process.env.TEST_DATABASE_URL;
const migration = async (name) => (await readFile(
  new URL(`../../database/migrations/${name}`, import.meta.url), "utf8",
)).replace(/^BEGIN;\s*/i, "").replace(/\s*COMMIT;\s*$/i, "");

describe.skipIf(!databaseUrl)("booking schema rollback in isolated PostgreSQL", () => {
  it("initializes a fresh database schema from the active migrations", async () => {
    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query("BEGIN");
      const schema = `booking_test_${randomUUID().replaceAll("-", "")}`;
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET LOCAL search_path TO "${schema}"`);
      for (const name of [
        "001_create_users.sql",
        "002_create_events_and_bookings.sql",
        "003_add_event_code_and_category.sql",
        "004_reuse_event_codes_and_add_categories.sql",
        "005_add_event_posters.sql",
        "006_add_booking_status.sql",
      ]) {
        await client.query(await migration(name));
      }
      const user = await client.query(
        "INSERT INTO users (name, email, password_hash) VALUES ('Test', 'test@example.test', 'hash') RETURNING id",
      );
      expect(user.rows).toHaveLength(1);
      expect((await client.query("SELECT COUNT(*)::int AS count FROM bookings")).rows[0].count).toBe(0);
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }
  });

  it("preserves bookings and inventory, and refuses to discard payment records", async () => {
    const client = new pg.Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      await client.query("BEGIN");
      const schema = `booking_test_${randomUUID().replaceAll("-", "")}`;
      await client.query(`CREATE SCHEMA "${schema}"`);
      await client.query(`SET LOCAL search_path TO "${schema}"`);
      await client.query("CREATE TABLE users (id bigint PRIMARY KEY)");
      await client.query("CREATE TABLE events (id bigint PRIMARY KEY, tickets_sold int NOT NULL)");
      await client.query(`CREATE TABLE bookings (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        user_id bigint NOT NULL REFERENCES users(id),
        event_id bigint NOT NULL REFERENCES events(id),
        status varchar(16) NOT NULL DEFAULT 'CONFIRMED'
          CHECK (status IN ('CONFIRMED', 'CANCELLED'))
      )`);
      await client.query("INSERT INTO users VALUES (1); INSERT INTO events VALUES (2, 4)");
      await client.query("INSERT INTO bookings (user_id, event_id) VALUES (1, 2)");
      for (const name of ["007_payment_reservations.sql", "008_payment_processing.sql"]) {
        await client.query(await migration(name));
      }
      const pending = await client.query(`INSERT INTO bookings
        (user_id, event_id, status, reservation_created_at, reservation_expires_at)
        VALUES (1, 2, 'PENDING_PAYMENT', now(), now() + interval '3 hours') RETURNING id`);
      await client.query(`INSERT INTO bookings
        (user_id, event_id, status, reservation_created_at, reservation_expires_at)
        VALUES (1, 2, 'EXPIRED', now(), now() + interval '3 hours')`);
      await client.query(`INSERT INTO payment_orders
        (booking_id, receipt, amount_paise, currency, status)
        VALUES ($1, 'order-test', 100, 'INR', 'CREATED')`, [pending.rows[0].id]);

      const rollback = await migration("010_remove_payment_schema.sql");
      await client.query("SAVEPOINT populated");
      await expect(client.query(rollback)).rejects.toThrow(/records exist/i);
      await client.query("ROLLBACK TO SAVEPOINT populated");
      await client.query("DELETE FROM payment_orders");
      await client.query(rollback);
      const bookings = await client.query("SELECT id, status FROM bookings ORDER BY id");
      expect(bookings.rows.map((row) => row.status)).toEqual(["CONFIRMED", "CONFIRMED", "CANCELLED"]);
      expect((await client.query("SELECT tickets_sold FROM events WHERE id = 2")).rows[0].tickets_sold).toBe(4);
      const next = await client.query("INSERT INTO bookings (user_id, event_id) VALUES (1, 2) RETURNING id, status");
      expect(Number(next.rows[0].id)).toBeGreaterThan(Number(bookings.rows[2].id));
      expect(next.rows[0].status).toBe("CONFIRMED");
    } finally {
      await client.query("ROLLBACK");
      await client.end();
    }
  });
});
