// Tests Cloudinary poster upload signing and backend image validation.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  MAX_POSTER_BYTES,
  PosterStorageConfigurationError,
  uploadPoster,
  validatePosterFile,
} from "../services/posterStorage.js";

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

describe("poster storage", () => {
  beforeEach(() => {
    vi.stubEnv("CLOUDINARY_CLOUD_NAME", "test-cloud");
    vi.stubEnv("CLOUDINARY_API_KEY", "test-api-key");
    vi.stubEnv("CLOUDINARY_API_SECRET", "test-api-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uploads a validated image to Cloudinary using a server-side signature", async () => {
    const secureUrl =
      "https://res.cloudinary.com/test-cloud/image/upload/v123/events/abc.jpg";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            secure_url: secureUrl,
            public_id: "events/abc",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    await expect(uploadPoster(jpeg, "image/jpeg")).resolves.toEqual({
      url: secureUrl,
      publicId: "events/abc",
    });

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(
      "https://api.cloudinary.com/v1_1/test-cloud/image/upload",
    );
    expect(options.method).toBe("POST");
    expect(options.body.get("api_key")).toBe("test-api-key");
    expect(options.body.get("api_key")).not.toBe("test-api-secret");
    expect(options.body.get("public_id")).toMatch(/^events\/[A-Za-z0-9-]+$/);
    expect(options.body.get("signature")).toMatch(/^[a-f0-9]{40}$/);
  });

  it("fails explicitly when Cloudinary credentials are not configured", async () => {
    vi.stubEnv("CLOUDINARY_API_SECRET", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(uploadPoster(jpeg, "image/jpeg")).rejects.toBeInstanceOf(
      PosterStorageConfigurationError,
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects unsupported image formats on the backend", () => {
    expect(() => validatePosterFile(Buffer.from("GIF89a"), "image/gif")).toThrow(
      /jpg, jpeg, png, or webp/i,
    );
  });

  it("rejects poster bytes larger than the configured maximum", () => {
    const oversizedJpeg = Buffer.alloc(MAX_POSTER_BYTES + 1);
    oversizedJpeg.set(jpeg.subarray(0, 3));

    expect(() => validatePosterFile(oversizedJpeg, "image/jpeg")).toThrow(
      /5 MB or smaller/i,
    );
  });

  it("rejects files whose bytes do not match their declared image type", () => {
    expect(() => validatePosterFile(Buffer.from("not jpeg"), "image/jpeg")).toThrow(
      /does not match/i,
    );
  });

  it.each([
    [
      "PNG",
      "image/png",
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ],
    ["WebP", "image/webp", Buffer.from("RIFF0000WEBP")],
  ])("accepts valid %s signatures", (_format, mimeType, bytes) => {
    expect(validatePosterFile(bytes, mimeType)).toBe(mimeType);
  });
});
