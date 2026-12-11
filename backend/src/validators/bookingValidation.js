// Validates booking payloads and restricts clients to supported booking fields.
import { normalizeDatabaseId } from "./databaseIdValidation.js";

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function validateBookingInput(body) {
  if (!isObject(body)) {
    return { data: null, error: "Booking data must be an object" };
  }

  const allowedFields = new Set(["eventId", "quantity"]);
  const unknownField = Object.keys(body).find(
    (field) => !allowedFields.has(field),
  );
  if (unknownField) {
    return { data: null, error: `Unsupported booking field: ${unknownField}` };
  }

  const eventId = normalizeDatabaseId(body.eventId);
  if (!eventId) {
    return { data: null, error: "eventId must be a positive integer" };
  }

  if (
    !Number.isInteger(body.quantity) ||
    body.quantity < 1 ||
    body.quantity > 2147483647
  ) {
    return { data: null, error: "quantity must be a positive whole number" };
  }

  return {
    data: {
      eventId,
      quantity: body.quantity,
    },
    error: null,
  };
}
