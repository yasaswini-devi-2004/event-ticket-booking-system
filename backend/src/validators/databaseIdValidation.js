const MAX_BIGINT = "9223372036854775807";

export function normalizeDatabaseId(value) {
  let id;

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
