// Creates capacity-safe ticket bookings and retrieves a user's booking history.
import pool from "../config/db.js";
import { EventConflictError, EventNotFoundError } from "./eventErrors.js";

function calculateTotalPrice(ticketPrice, quantity) {
  // Use integer cents to avoid floating-point rounding in ticket totals.
  const unitPriceCents = BigInt(Math.round(Number(ticketPrice) * 100));
  const totalCents = unitPriceCents * BigInt(quantity);
  const wholeUnits = totalCents / 100n;
  const cents = String(totalCents % 100n).padStart(2, "0");

  return `${wholeUnits}.${cents}`;
}

export async function createBooking(userId, { eventId, quantity }) {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    // FOR UPDATE serializes bookings for this event to prevent capacity oversells.
    const eventResult = await client.query(
      `SELECT id, ticket_price, capacity, tickets_sold, starts_at,
              is_published, is_available
       FROM events
       WHERE id = $1 AND deleted_at IS NULL
       FOR UPDATE`,
      [eventId],
    );
    const event = eventResult.rows[0];

    if (!event) {
      throw new EventNotFoundError();
    }
    if (
      !event.is_published ||
      !event.is_available ||
      new Date(event.starts_at) <= new Date()
    ) {
      throw new EventConflictError("Event is not available for booking");
    }
    if (Number(event.tickets_sold) + quantity > Number(event.capacity)) {
      throw new EventConflictError("Not enough tickets are available");
    }

    const unitPrice = Number(event.ticket_price).toFixed(2);
    const result = await client.query(
      `INSERT INTO bookings (
         user_id, event_id, quantity, unit_price, total_price
       )
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, user_id, event_id, quantity, unit_price, total_price, created_at`,
      [
        userId,
        eventId,
        quantity,
        unitPrice,
        calculateTotalPrice(event.ticket_price, quantity),
      ],
    );

    await client.query(
      `UPDATE events
       SET tickets_sold = tickets_sold + $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [quantity, eventId],
    );
    await client.query("COMMIT");
    transactionStarted = false;

    return result.rows[0];
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK");
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function listUserBookings(userId) {
  const result = await pool.query(
    `SELECT b.id, b.user_id, b.event_id, b.quantity, b.unit_price,
            b.total_price, b.created_at, e.title, e.venue, e.starts_at
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1
     ORDER BY b.created_at DESC`,
    [userId],
  );
  return result.rows;
}
