// Tests binary request bodies are sent without JSON conversion.
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../services/apiClient.js";

describe("apiRequest", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.cookie = 'csrf_token=; Max-Age=0; path=/';
  });

  it("sends poster bytes with their image content type", async () => {
    const file = new Blob(["poster bytes"], { type: "image/png" });
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: vi.fn().mockResolvedValue({ poster: { publicId: "events/id" } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      apiRequest("/api/events/poster", {
        method: "POST",
        headers: { "Content-Type": file.type },
        body: file,
      }),
    ).resolves.toEqual({ poster: { publicId: "events/id" } });

    expect(fetchMock.mock.calls[0][1].body).toBe(file);
    expect(fetchMock.mock.calls[0][1].headers.get("Content-Type")).toBe(
      "image/png",
    );
  });

  it("sends booking requests with credentials and the CSRF cookie", async () => {
    document.cookie = 'csrf_token=test-token; path=/';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: vi.fn().mockResolvedValue({ booking: { id: '42' } }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await apiRequest('/api/bookings', {
      method: 'POST',
      body: { eventId: '7', quantity: 2 },
    });

    const options = fetchMock.mock.calls[0][1];
    expect(options.credentials).toBe('include');
    expect(options.headers.get('X-CSRF-Token')).toBe('test-token');
    expect(options.headers.get('Content-Type')).toBe('application/json');
    expect(JSON.parse(options.body)).toEqual({ eventId: '7', quantity: 2 });
  });

  it("sends cancellation requests with credentials and the CSRF cookie", async () => {
    document.cookie = 'csrf_token=test-token; path=/';
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: vi.fn().mockResolvedValue({ booking: { id: '42', status: 'CANCELLED' } }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await apiRequest('/api/bookings/42/cancel', { method: 'POST' });

    const options = fetchMock.mock.calls[0][1];
    expect(options.credentials).toBe('include');
    expect(options.headers.get('X-CSRF-Token')).toBe('test-token');
  });
});
