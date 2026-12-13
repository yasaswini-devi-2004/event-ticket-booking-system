// Reads and modifies event records, including publication and availability state.
import pool from "../config/db.js";
import {
  EventConflictError,
  EventDataConflictError,
  EventNotFoundError,
} from "./eventErrors.js";
import {
  removeUnusedPoster,
  withPosterReferenceLock,
} from "./posterReferences.js";

const EVENT_COLUMNS =
  "id, event_code, title, category, description, venue, starts_at, ends_at, ticket_price, capacity, tickets_sold, is_published, is_available, poster_url, poster_public_id, created_at, updated_at";
const MANAGEABLE_EVENT_COLUMNS =
  "id, event_code, title, category, description, venue, starts_at, ends_at, ticket_price, capacity, tickets_sold, is_published, is_available, poster_url, poster_public_id";

const UPDATE_COLUMNS = {
  event_code: "event_code",
  title: "title",
  category: "category",
  description: "description",
  venue: "venue",
  starts_at: "starts_at",
  ends_at: "ends_at",
  ticket_price: "ticket_price",
  capacity: "capacity",
  is_published: "is_published",
  is_available: "is_available",
  poster_url: "poster_url",
  poster_public_id: "poster_public_id",
};

export async function listPublishedEvents() {
  const result = await pool.query(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE is_published = TRUE AND deleted_at IS NULL
       AND starts_at > statement_timestamp()
     ORDER BY starts_at ASC`,
  );
  return result.rows;
}

export async function searchPublishedEvents(filters) {
  const conditions = [
    "is_published = TRUE",
    "deleted_at IS NULL",
    "starts_at > statement_timestamp()",
  ];
  const values = [];
  const add = (value, condition) => {
    values.push(value);
    conditions.push(condition.replace("?", `$${values.length}`));
  };
  for (const [field, column] of [["name", "title"], ["venue", "venue"]]) {
    if (filters[field]) {
      const escaped = filters[field].replace(/[\\%_]/g, "\\$&");
      add(`%${escaped}%`, `${column} ILIKE ? ESCAPE E'\\\\'`);
    }
  }
  if (filters.category) add(filters.category, "LOWER(category) = LOWER(?)");
  if (filters.startDate) add(`${filters.startDate}T00:00:00.000Z`, "starts_at >= ?::timestamptz");
  if (filters.endDate) add(`${filters.endDate}T00:00:00.000Z`, "starts_at < ?::timestamptz + INTERVAL '1 day'");
  if (filters.minPrice !== undefined) add(filters.minPrice, "ticket_price >= ?::numeric");
  if (filters.maxPrice !== undefined) add(filters.maxPrice, "ticket_price <= ?::numeric");

  const result = await pool.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE ${conditions.join(" AND ")} ORDER BY starts_at ASC`,
    values,
  );
  return result.rows;
}

export async function listManageableEvents() {
  const result = await pool.query(
    `SELECT ${MANAGEABLE_EVENT_COLUMNS}
     FROM events
     WHERE deleted_at IS NULL
     ORDER BY starts_at ASC, id ASC`,
  );
  return result.rows;
}

export async function getPublishedEvent(eventId) {
  const result = await pool.query(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE id = $1 AND is_published = TRUE AND deleted_at IS NULL`,
    [eventId],
  );

  if (!result.rows[0]) {
    throw new EventNotFoundError();
  }

  return result.rows[0];
}

export async function createEvent(data) {
  let result;
  try {
    result = await withPosterReferenceLock(data.poster_public_id, (client) => client.query(
      `INSERT INTO events (
       event_code, title, category, description, venue, starts_at, ends_at,
       ticket_price, capacity, is_published, is_available, poster_url,
       poster_public_id
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING ${EVENT_COLUMNS}`,
      [
        data.event_code,
        data.title,
        data.category,
        data.description,
        data.venue,
        data.starts_at,
        data.ends_at,
        data.ticket_price,
        data.capacity,
        data.is_published,
        data.is_available,
        data.poster_url ?? null,
        data.poster_public_id ?? null,
      ],
    ));
  } catch (error) {
    if (
      error.code === "23505" &&
      error.constraint === "events_event_code_unique"
    ) {
      throw new EventConflictError("Event code already exists");
    }
    if (
      error.code === "23514" &&
      error.constraint === "events_category_valid"
    ) {
      throw new EventDataConflictError("category must be a supported category");
    }
    throw error;
  }

  return result.rows[0];
}

export async function updateEvent(eventId, data) {
  const fields = Object.keys(data);
  const values = [eventId];
  let previousPosterId;
  const changesPoster = Object.hasOwn(data, "poster_public_id");
  // SQL parameters protect values; this allow-list protects dynamic column names.
  const assignments = fields.map((field) => {
    const column = UPDATE_COLUMNS[field];
    values.push(data[field]);
    return `${column} = $${values.length}`;
  });

  let whereClause = "id = $1 AND deleted_at IS NULL";
  if (data.capacity !== undefined) {
    // Apply this check atomically with the update to avoid racing new bookings.
    values.push(data.capacity);
    whereClause += ` AND tickets_sold <= $${values.length}`;
  }

  let result;
  try {
    result = await withPosterReferenceLock(
      data.poster_public_id,
      async (client) => {
        if (changesPoster) {
          const previousPoster = await client.query(
            "SELECT poster_public_id FROM events WHERE id = $1 AND deleted_at IS NULL FOR UPDATE",
            [eventId],
          );
          previousPosterId = previousPoster.rows[0]?.poster_public_id;
        }
        return client.query(
          `UPDATE events
           SET ${assignments.join(", ")}, updated_at = CURRENT_TIMESTAMP
           WHERE ${whereClause}
           RETURNING ${EVENT_COLUMNS}`,
          values,
        );
      },
      changesPoster,
    );
  } catch (error) {
    if (
      data.poster_public_id &&
      data.poster_public_id !== previousPosterId
    ) {
      await removeUnusedPoster(
        data.poster_public_id,
        "clean up an unused event poster",
      );
    }
    if (
      error.code === "23505" &&
      error.constraint === "events_event_code_unique"
    ) {
      throw new EventConflictError("Event code already exists");
    }
    if (error.code === "23514" && error.constraint === "events_dates_order") {
      throw new EventDataConflictError("endsAt must be after startsAt");
    }
    if (
      error.code === "23514" &&
      error.constraint === "events_sold_within_capacity"
    ) {
      throw new EventConflictError(
        "Capacity cannot be lower than tickets already sold",
      );
    }
    throw error;
  }

  if (result.rows[0]) {
    if (
      previousPosterId &&
      previousPosterId !== data.poster_public_id
    ) {
      await removeUnusedPoster(
        previousPosterId,
        "remove the replaced event poster",
      );
    }
    return result.rows[0];
  }

  if (
    data.poster_public_id &&
    data.poster_public_id !== previousPosterId
  ) {
    await removeUnusedPoster(
      data.poster_public_id,
      "clean up an unused event poster",
    );
  }

  const existing = await pool.query(
    "SELECT id, tickets_sold FROM events WHERE id = $1 AND deleted_at IS NULL",
    [eventId],
  );
  if (!existing.rows[0]) {
    throw new EventNotFoundError();
  }
  if (
    data.capacity !== undefined &&
    data.capacity < existing.rows[0].tickets_sold
  ) {
    throw new EventConflictError(
      "Capacity cannot be lower than tickets already sold",
    );
  }

  throw new EventNotFoundError();
}

export async function setEventAvailability(eventId, isAvailable) {
  const result = await pool.query(
    `UPDATE events
     SET is_available = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING ${EVENT_COLUMNS}`,
    [eventId, isAvailable],
  );

  if (!result.rows[0]) {
    throw new EventNotFoundError();
  }

  return result.rows[0];
}

export async function addEventSeats(eventId, seats) {
  let result;
  try {
    result = await pool.query(
      `UPDATE events
       SET capacity = capacity + $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2 AND deleted_at IS NULL
       RETURNING ${EVENT_COLUMNS}`,
      [seats, eventId],
    );
  } catch (error) {
    if (error.code === "22003") {
      throw new EventConflictError(
        "Additional seats would exceed the maximum event capacity limit",
      );
    }
    throw error;
  }

  if (!result.rows[0]) {
    throw new EventNotFoundError();
  }

  return result.rows[0];
}

export async function deleteEvent(eventId) {
  // Soft deletion preserves bookings that reference this event.
  const result = await pool.query(
    `UPDATE events
     SET is_published = FALSE,
         is_available = FALSE,
         deleted_at = CURRENT_TIMESTAMP,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1 AND deleted_at IS NULL
     RETURNING id`,
    [eventId],
  );

  if (!result.rows[0]) {
    throw new EventNotFoundError();
  }
}
