// Validates event poster content and stores images in persistent Cloudinary storage.
import { createHash, randomUUID } from "node:crypto";

export const MAX_POSTER_BYTES = 5 * 1024 * 1024;

const MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export class PosterValidationError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "PosterValidationError";
    this.status = status;
  }
}

export class PosterStorageConfigurationError extends Error {
  constructor() {
    super("Cloudinary poster storage is not configured.");
    this.name = "PosterStorageConfigurationError";
  }
}

export function validatePosterFile(buffer, contentType) {
  const mimeType = contentType?.split(";")[0].trim().toLowerCase();
  if (!MIME_TYPES.has(mimeType)) {
    throw new PosterValidationError(
      "Poster must be a JPG, JPEG, PNG, or WebP image.",
      415,
    );
  }

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new PosterValidationError("Choose a non-empty image file.", 400);
  }
  if (buffer.length > MAX_POSTER_BYTES) {
    throw new PosterValidationError("Poster image must be 5 MB or smaller.", 413);
  }

  const isJpeg =
    mimeType === "image/jpeg" &&
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isPng =
    mimeType === "image/png" &&
    buffer.subarray(0, 8).equals(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  const isWebp =
    mimeType === "image/webp" &&
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";

  if (!isJpeg && !isPng && !isWebp) {
    throw new PosterValidationError(
      "The selected file does not match its image format.",
      400,
    );
  }

  return mimeType;
}

function getCloudinaryCredentials() {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
    process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new PosterStorageConfigurationError();
  }

  return {
    cloudName: CLOUDINARY_CLOUD_NAME,
    apiKey: CLOUDINARY_API_KEY,
    apiSecret: CLOUDINARY_API_SECRET,
  };
}

function createSignature(parameters, apiSecret) {
  const serialized = Object.keys(parameters)
    .sort()
    .map((key) => `${key}=${parameters[key]}`)
    .join("&");
  return createHash("sha1")
    .update(`${serialized}${apiSecret}`)
    .digest("hex");
}

export async function uploadPoster(buffer, contentType) {
  const mimeType = validatePosterFile(buffer, contentType);
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  const timestamp = Math.floor(Date.now() / 1000);
  const publicId = `events/${randomUUID()}`;
  const parameters = { public_id: publicId, timestamp };
  const form = new FormData();
  const extension = mimeType === "image/jpeg" ? "jpg" : mimeType.split("/")[1];

  form.append("file", new Blob([buffer], { type: mimeType }), `poster.${extension}`);
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("public_id", publicId);
  form.append("signature", createSignature(parameters, apiSecret));

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    { method: "POST", body: form },
  );
  const result = await response.json();
  if (
    !response.ok ||
    typeof result.secure_url !== "string" ||
    typeof result.public_id !== "string"
  ) {
    throw new Error("Cloudinary could not store the event poster.");
  }

  return { url: result.secure_url, publicId: result.public_id };
}

export async function deletePoster(publicId) {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  const timestamp = Math.floor(Date.now() / 1000);
  const parameters = { public_id: publicId, timestamp };
  const form = new FormData();

  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("public_id", publicId);
  form.append("signature", createSignature(parameters, apiSecret));

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`,
    { method: "POST", body: form },
  );
  if (!response.ok) {
    throw new Error("Cloudinary could not remove the event poster.");
  }
}
