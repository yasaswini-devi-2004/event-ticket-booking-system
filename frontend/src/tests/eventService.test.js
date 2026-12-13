// Tests event API services use the shared client and validate response shapes.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../services/apiClient.js';
import {
  addAdminEventSeats,
  createAdminEvent,
  deleteAdminEvent,
  getPublishedEvent,
  listAdminEvents,
  listPublishedEvents,
  uploadAdminEventPoster,
  updateAdminEvent,
} from '../services/eventService.js';

vi.mock('../services/apiClient.js', () => ({
  apiRequest: vi.fn(),
}));

describe('event service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('public event service', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('retrieves published events from the public endpoint', async () => {
      const events = [{ id: 12, title: 'Summer Sounds' }];
      apiRequest.mockResolvedValue({ events });

      await expect(listPublishedEvents()).resolves.toEqual(events);
      expect(apiRequest).toHaveBeenCalledWith(
        '/api/events',
        expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) }),
      );
    });

    it('rejects an invalid public event listing response', async () => {
      apiRequest.mockResolvedValue({ events: null });

      await expect(listPublishedEvents()).rejects.toThrow(
        /event listing response was invalid/i,
      );
    });

    it('deduplicates concurrent public event listing requests', async () => {
      let resolveRequest;
      apiRequest.mockReturnValue(
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
      );

      const firstRequest = listPublishedEvents();
      const secondRequest = listPublishedEvents();
      resolveRequest({ events: [] });

      await expect(Promise.all([firstRequest, secondRequest])).resolves.toEqual([
        [],
        [],
      ]);
      expect(apiRequest).toHaveBeenCalledOnce();
    });

    it('starts a fresh request after invalidation without letting an old request clear it', async () => {
      let resolveOld;
      let resolveNew;
      apiRequest
        .mockReturnValueOnce(new Promise((resolve) => { resolveOld = resolve; }))
        .mockReturnValueOnce(new Promise((resolve) => { resolveNew = resolve; }));
      const oldRequest = listPublishedEvents();
      const newRequest = listPublishedEvents({ fresh: true });
      resolveOld({ events: [{ id: 1 }] });
      await oldRequest;
      const joinedRequest = listPublishedEvents();
      resolveNew({ events: [{ id: 2 }] });

      await expect(Promise.all([newRequest, joinedRequest])).resolves.toEqual([
        [{ id: 2 }],
        [{ id: 2 }],
      ]);
      expect(apiRequest).toHaveBeenCalledTimes(2);
    });

    it('reports a timed-out event request instead of loading indefinitely', async () => {
      vi.useFakeTimers();
      try {
        apiRequest.mockImplementation((_path, { signal }) => new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }));
        const request = listPublishedEvents({ fresh: true });
        const outcome = expect(request).rejects.toThrow(/timed out/i);
        await vi.advanceTimersByTimeAsync(15000);
        await outcome;
      } finally {
        vi.useRealTimers();
      }
    });

    it('retrieves a published event from its public details endpoint', async () => {
      const event = { id: 12, title: 'Summer Sounds' };
      apiRequest.mockResolvedValue({ event });

      await expect(getPublishedEvent('12')).resolves.toEqual(event);
      expect(apiRequest).toHaveBeenCalledWith('/api/events/12');
    });
  });

  it('retrieves events from the admin-only listing endpoint', async () => {
    const events = [{ id: '12', title: 'Summer Sounds' }];
    apiRequest.mockResolvedValue({ events });

    await expect(listAdminEvents()).resolves.toEqual(events);
    expect(apiRequest).toHaveBeenCalledWith(
      '/api/events/admin',
      expect.objectContaining({ cache: 'no-store', signal: expect.any(AbortSignal) }),
    );
  });

  it('times out an unresponsive admin listing request', async () => {
    vi.useFakeTimers();
    try {
      apiRequest.mockImplementation((_path, { signal }) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      }));
      const request = listAdminEvents();
      const outcome = expect(request).rejects.toThrow(/timed out/i);
      await vi.advanceTimersByTimeAsync(15000);
      await outcome;
    } finally {
      vi.useRealTimers();
    }
  });

  it('propagates API failures for the page to display', async () => {
    const error = new Error('Unable to load events');
    apiRequest.mockRejectedValue(error);

    await expect(listAdminEvents()).rejects.toBe(error);
  });

  it('creates an event through the existing POST /api/events endpoint', async () => {
    const data = { eventCode: 'TEST-2030', title: 'Test Event' };
    const result = { event: { id: '12', ...data } };
    apiRequest.mockResolvedValue(result);

    await expect(createAdminEvent(data)).resolves.toEqual(result);
    expect(apiRequest).toHaveBeenCalledWith('/api/events', {
      method: 'POST',
      body: data,
    });
  });

  it('announces successful event mutations for open dashboards', async () => {
    const listener = vi.fn();
    window.addEventListener('event-data-changed', listener);
    apiRequest.mockResolvedValue({ event: { id: '12' } });

    await createAdminEvent({ title: 'Test Event' });
    await updateAdminEvent('12', { title: 'Updated Event' });
    await addAdminEventSeats('12', 2);
    await deleteAdminEvent('12');

    expect(listener).toHaveBeenCalledTimes(4);
    window.removeEventListener('event-data-changed', listener);
  });

  it.each([
    ['creation', () => createAdminEvent({ title: 'Created' })],
    ['update', () => updateAdminEvent('12', { title: 'Updated' })],
    ['deletion', () => deleteAdminEvent('12')],
    ['additional seats', () => addAdminEventSeats('12', 2)],
  ])('retrieves fresh events after %s while an older read is pending', async (_label, mutate) => {
    let resolveOld;
    let listCalls = 0;
    apiRequest.mockImplementation((path, options) => {
      if (path === '/api/events' && !options?.method) {
        listCalls += 1;
        return listCalls === 1
          ? new Promise((resolve) => { resolveOld = resolve; })
          : Promise.resolve({ events: [{ id: '12', title: 'Latest' }] });
      }
      return Promise.resolve({ event: { id: '12' } });
    });
    const oldRequest = listPublishedEvents();
    await mutate();
    await expect(listPublishedEvents()).resolves.toEqual([{ id: '12', title: 'Latest' }]);
    resolveOld({ events: [] });
    await oldRequest;
    expect(listCalls).toBe(2);
  });

  it('updates an event through PATCH /api/events/:eventId', async () => {
    const data = { title: 'Updated Event' };
    const result = { event: { id: '12', ...data } };
    apiRequest.mockResolvedValue(result);

    await expect(updateAdminEvent('12', data)).resolves.toEqual(result);
    expect(apiRequest).toHaveBeenCalledWith('/api/events/12', {
      method: 'PATCH',
      body: data,
    });
  });

  it('uploads poster bytes through the admin-only poster endpoint', async () => {
    const file = new File(['image'], 'poster.webp', { type: 'image/webp' });
    const result = {
      poster: {
        url: 'https://res.cloudinary.com/demo/image/upload/poster.webp',
        publicId: 'events/poster',
      },
    };
    apiRequest.mockResolvedValue(result);

    await expect(uploadAdminEventPoster(file)).resolves.toEqual(result);
    expect(apiRequest).toHaveBeenCalledWith('/api/events/poster', {
      method: 'POST',
      headers: { 'Content-Type': 'image/webp' },
      body: file,
    });
  });

  it('deletes an event through DELETE /api/events/:eventId', async () => {
    apiRequest.mockResolvedValue(null);

    await expect(deleteAdminEvent('12')).resolves.toBeNull();
    expect(apiRequest).toHaveBeenCalledWith('/api/events/12', {
      method: 'DELETE',
    });
  });

  it('adds seats through POST /api/events/:eventId/add-seats', async () => {
    const result = { event: { id: '12', capacity: 550, tickets_sold: 125 } };
    apiRequest.mockResolvedValue(result);

    await expect(addAdminEventSeats('12', 50)).resolves.toEqual(result);
    expect(apiRequest).toHaveBeenCalledWith('/api/events/12/add-seats', {
      method: 'POST',
      body: { seats: 50 },
    });
  });
});
