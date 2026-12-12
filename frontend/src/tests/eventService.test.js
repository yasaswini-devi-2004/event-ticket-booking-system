// Tests that admin event listing uses the shared API client and surfaces failures.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../services/apiClient.js';
import {
  addAdminEventSeats,
  createAdminEvent,
  deleteAdminEvent,
  listAdminEvents,
  updateAdminEvent,
} from '../services/eventService.js';

vi.mock('../services/apiClient.js', () => ({
  apiRequest: vi.fn(),
}));

describe('listAdminEvents', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retrieves events from the admin-only listing endpoint', async () => {
    const events = [{ id: '12', title: 'Summer Sounds' }];
    apiRequest.mockResolvedValue({ events });

    await expect(listAdminEvents()).resolves.toEqual(events);
    expect(apiRequest).toHaveBeenCalledWith('/api/events/admin');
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
