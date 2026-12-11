// Tests that admin event listing uses the shared API client and surfaces failures.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../services/apiClient.js';
import {
  createAdminEvent,
  listAdminEvents,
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
});
