// Validates PostgreSQL BIGINT identifiers without losing precision.
const MAX_BIGINT = "9223372036854775807";

export function normalizeDatabaseId(value) {
  let id;

  // Keep BIGINT IDs as strings when they exceed JavaScript's safe integer range.
  if (typeof value === "string") {
    id = value;
  } else if (typeof value === "number" && Number.isSafeInteger(value)) {
    id = String(value);
  } else {
    return null;
  }

  if (!/^[1-9]\d*$/.test(id)) {
    return null;
  }

  if (
    id.length > MAX_BIGINT.length ||
    (id.length === MAX_BIGINT.length && id > MAX_BIGINT)
  ) {
    return null;
  }

  return id;
}
