// Validates event payloads and converts API fields into database-ready values.
import { normalizeDatabaseId } from "./databaseIdValidation.js";

const EVENT_FIELDS = new Set([
  "eventCode",
  "title",
  "category",
  "description",
  "venue",
  "startsAt",
  "endsAt",
  "ticketPrice",
  "capacity",
  "isPublished",
  "isAvailable",
  "posterUrl",
  "posterPublicId",
]);
const EVENT_CATEGORIES = [
  "Music",
  "Comedy",
  "Sports",
  "Theatre",
  "Festival",
  "Skit",
  "Workshops",
  "Other",
];

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseDate(value, field) {
  if (typeof value !== "string" || Number.isNaN(Date.parse(value))) {
    return { error: `${field} must be a valid date` };
  }

  return { value: new Date(value).toISOString() };
}

function validatePosterReference(url, publicId) {
  if (url === null && publicId === null) {
    return { data: { poster_url: null, poster_public_id: null }, error: null };
  }
  if (
    typeof url !== "string" ||
    typeof publicId !== "string" ||
    !/^events\/[A-Za-z0-9_-]+$/.test(publicId)
  ) {
    return {
      data: null,
      error: "posterUrl and posterPublicId must identify an uploaded event poster",
    };
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    return { data: null, error: "posterUrl must be a valid Cloudinary URL" };
  }

  const expectedPath = `/${cloudName}/image/upload/`;
  const publicIdPattern = new RegExp(
    `(?:v\\d+/)?${publicId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.(?:jpg|jpeg|png|webp)$`,
  );
  if (
    !cloudName ||
    parsedUrl.protocol !== "https:" ||
    parsedUrl.hostname !== "res.cloudinary.com" ||
    !parsedUrl.pathname.includes(expectedPath) ||
    !publicIdPattern.test(parsedUrl.pathname.split("/").slice(-2).join("/"))
  ) {
    return {
      data: null,
      error: "posterUrl must reference the uploaded Cloudinary event poster",
    };
  }

  return {
    data: { poster_url: url, poster_public_id: publicId },
    error: null,
  };
}

export function isValidId(value) {
  return normalizeDatabaseId(value) !== null;
}

export function validateEventSearch(query) {
  const allowed = new Set(["name", "venue", "category", "startDate", "endDate", "minPrice", "maxPrice"]);
  const data = {};
  for (const [key, value] of Object.entries(query)) {
    if (!allowed.has(key) || typeof value !== "string" || !value.trim() || value.length > 255) {
      return { data: null, error: `Invalid search filter: ${key}` };
    }
    data[key] = value.trim();
  }
  for (const key of ["startDate", "endDate"]) {
    if (data[key]) {
      const date = data[key];
      const timestamp = Date.parse(`${date}T00:00:00.000Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(timestamp) ||
          new Date(timestamp).toISOString().slice(0, 10) !== date) {
        return { data: null, error: `${key} must be a valid YYYY-MM-DD date` };
      }
    }
  }
  if (data.startDate && data.endDate && data.startDate > data.endDate) {
    return { data: null, error: "startDate must be on or before endDate" };
  }
  for (const key of ["minPrice", "maxPrice"]) {
    if (data[key] !== undefined && !/^\d{1,8}(?:\.\d{1,2})?$/.test(data[key])) {
      return { data: null, error: `${key} must be a non-negative price with at most two decimals` };
    }
  }
  if (data.minPrice !== undefined && data.maxPrice !== undefined &&
      Number(data.minPrice) > Number(data.maxPrice)) {
    return { data: null, error: "minPrice must not exceed maxPrice" };
  }
  return { data, error: null };
}

export function validateEventInput(body, { partial = false } = {}) {
  if (!isObject(body)) {
    return { data: null, error: "Event data must be an object" };
  }

  const unknownField = Object.keys(body).find(
    (field) => !EVENT_FIELDS.has(field),
  );
  if (unknownField) {
    return { data: null, error: `Unsupported event field: ${unknownField}` };
  }

  if (partial && Object.keys(body).length === 0) {
    return { data: null, error: "At least one event field is required" };
  }

  const data = {};
  const requiredFields = partial
    ? []
    : [
        "eventCode",
        "title",
        "venue",
        "category",
        "startsAt",
        "endsAt",
        "ticketPrice",
        "capacity",
      ];

  for (const field of requiredFields) {
    if (body[field] === undefined || body[field] === null) {
      return { data: null, error: `${field} is required` };
    }
  }

  if (body.eventCode !== undefined) {
    if (
      typeof body.eventCode !== "string" ||
      !body.eventCode.trim() ||
      body.eventCode.trim().length > 50
    ) {
      return { data: null, error: "eventCode must be 1 to 50 characters" };
    }
    data.event_code = body.eventCode.trim().toUpperCase();
  }

  if (body.title !== undefined) {
    if (
      typeof body.title !== "string" ||
      !body.title.trim() ||
      body.title.trim().length > 150
    ) {
      return { data: null, error: "title must be 1 to 150 characters" };
    }
    data.title = body.title.trim();
  }

  if (body.category !== undefined) {
    if (typeof body.category !== "string") {
      return { data: null, error: "category must be a supported category" };
    }
    const category = EVENT_CATEGORIES.find(
      (value) => value.toLowerCase() === body.category.trim().toLowerCase(),
    );
    if (!category) {
      return { data: null, error: "category must be a supported category" };
    }
    data.category = category;
  }

  if (body.description !== undefined) {
    if (
      body.description !== null &&
      (typeof body.description !== "string" ||
        body.description.length > 5000)
    ) {
      return { data: null, error: "description must be 5000 characters or fewer" };
    }
    data.description = body.description?.trim() || null;
  } else if (!partial) {
    data.description = null;
  }

  if (body.venue !== undefined) {
    if (
      typeof body.venue !== "string" ||
      !body.venue.trim() ||
      body.venue.trim().length > 255
    ) {
      return { data: null, error: "venue must be 1 to 255 characters" };
    }
    data.venue = body.venue.trim();
  }

  for (const field of ["startsAt", "endsAt"]) {
    if (body[field] !== undefined) {
      const parsed = parseDate(body[field], field);
      if (parsed.error) {
        return { data: null, error: parsed.error };
      }
      data[field === "startsAt" ? "starts_at" : "ends_at"] = parsed.value;
    }
  }

  if (
    data.starts_at &&
    new Date(data.starts_at).getTime() <= Date.now()
  ) {
    return { data: null, error: "startsAt must be in the future" };
  }

  if (
    data.starts_at &&
    data.ends_at &&
    new Date(data.starts_at) >= new Date(data.ends_at)
  ) {
    return { data: null, error: "endsAt must be after startsAt" };
  }

  if (body.posterUrl !== undefined || body.posterPublicId !== undefined) {
    if (
      body.posterUrl === undefined ||
      body.posterPublicId === undefined
    ) {
      return {
        data: null,
        error: "posterUrl and posterPublicId must be provided together",
      };
    }

    const poster = validatePosterReference(
      body.posterUrl,
      body.posterPublicId,
    );
    if (poster.error) {
      return { data: null, error: poster.error };
    }
    Object.assign(data, poster.data);
  }

  if (body.ticketPrice !== undefined) {
    // Reject values that cannot be represented as an exact number of cents.
    if (
      typeof body.ticketPrice !== "number" ||
      !Number.isFinite(body.ticketPrice) ||
      body.ticketPrice < 0 ||
      body.ticketPrice > 99999999.99 ||
      Number(body.ticketPrice.toFixed(2)) !== body.ticketPrice
    ) {
      return {
        data: null,
        error: "ticketPrice must be a non-negative amount with at most 2 decimals",
      };
    }
    data.ticket_price = body.ticketPrice.toFixed(2);
  }

  if (body.capacity !== undefined) {
    if (
      !Number.isInteger(body.capacity) ||
      body.capacity < 1 ||
      body.capacity > 2147483647
    ) {
      return { data: null, error: "capacity must be a positive whole number" };
    }
    data.capacity = body.capacity;
  }

  for (const [inputField, databaseField, defaultValue] of [
    ["isPublished", "is_published", false],
    ["isAvailable", "is_available", true],
  ]) {
    if (body[inputField] !== undefined) {
      if (typeof body[inputField] !== "boolean") {
        return { data: null, error: `${inputField} must be a boolean` };
      }
      data[databaseField] = body[inputField];
    } else if (!partial) {
      data[databaseField] = defaultValue;
    }
  }

  return { data, error: null };
}

export function validateAvailabilityInput(body) {
  if (
    !isObject(body) ||
    Object.keys(body).length !== 1 ||
    typeof body.isAvailable !== "boolean"
  ) {
    return {
      data: null,
      error: "isAvailable must be a boolean",
    };
  }

  return { data: { isAvailable: body.isAvailable }, error: null };
}

export function validateAddSeatsInput(body) {
  if (
    !isObject(body) ||
    Object.keys(body).length !== 1 ||
    !Number.isInteger(body.seats) ||
    body.seats < 1 ||
    body.seats > 2147483647
  ) {
    return {
      data: null,
      error: "seats must be a positive whole number",
    };
  }

  return { data: { seats: body.seats }, error: null };
}
