// Tests booking requests use the existing credentialed API client.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest } from '../services/apiClient.js';
import { cancelBooking, createBooking, listMyBookings } from '../services/bookingService.js';

vi.mock('../services/apiClient.js', () => ({
  apiRequest: vi.fn(),
}));

describe('booking service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it('submits only the event ID and ticket quantity', async () => {
    const booking = {
      id: '42',
      event_id: '7',
      quantity: 2,
      unit_price: '20.00',
      total_price: '40.00',
      created_at: '2098-01-02T10:00:00.000Z',
      status: 'CONFIRMED',
    };
    apiRequest.mockResolvedValue({ booking });
    const listener = vi.fn();
    window.addEventListener('event-data-changed', listener);

    await expect(createBooking({ eventId: '7', quantity: 2 })).resolves.toEqual(booking);
    expect(apiRequest).toHaveBeenCalledWith('/api/bookings', {
      method: 'POST',
      body: { eventId: '7', quantity: 2 },
    });
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener('event-data-changed', listener);
  });

  it('reports an incomplete success response as an unknown outcome', async () => {
    apiRequest.mockResolvedValue({ booking: { id: '42' } });

    await expect(createBooking({ eventId: '7', quantity: 2 })).rejects.toThrow(
      /booking.*may.*created/i,
    );
  });

  it('does not present a non-confirmed booking as confirmed', async () => {
    apiRequest.mockResolvedValue({ booking: {
      id: '42', event_id: '7', quantity: 2, total_price: '40.00',
      created_at: '2098-01-02T10:00:00.000Z', status: 'CANCELLED',
    } });
    await expect(createBooking({ eventId: '7', quantity: 2 })).rejects.toThrow(/response was incomplete/i);
  });

  it('propagates booking API failures', async () => {
    const error = new Error('Network unavailable');
    apiRequest.mockRejectedValue(error);

    await expect(createBooking({ eventId: '7', quantity: 2 })).rejects.toBe(error);
  });

  it('retrieves only the signed-in user’s booking history', async () => {
    const bookings = [{ id: '42', status: 'CONFIRMED' }];
    apiRequest.mockResolvedValue({ bookings });

    await expect(listMyBookings()).resolves.toEqual(bookings);
    expect(apiRequest).toHaveBeenCalledWith('/api/bookings/me');
  });

  it('rejects invalid booking history responses', async () => {
    apiRequest.mockResolvedValue({ bookings: null });
    await expect(listMyBookings()).rejects.toThrow(/booking history response was invalid/i);
    apiRequest.mockResolvedValue({ bookings: [null] });
    await expect(listMyBookings()).rejects.toThrow(/booking history response was invalid/i);
  });

  it('cancels a booking through the existing booking API', async () => {
    const booking = { id: '42', status: 'CANCELLED' };
    apiRequest.mockResolvedValue({ booking });
    const listener = vi.fn();
    window.addEventListener('event-data-changed', listener);

    await expect(cancelBooking('42')).resolves.toEqual(booking);
    expect(apiRequest).toHaveBeenCalledWith('/api/bookings/42/cancel', { method: 'POST' });
    expect(listener).toHaveBeenCalledOnce();
    window.removeEventListener('event-data-changed', listener);
  });

  it('treats an incomplete cancellation response as an unknown outcome', async () => {
    apiRequest.mockResolvedValue({ booking: { id: '42', status: 'CONFIRMED' } });
    await expect(cancelBooking('42')).rejects.toThrow(/cancellation.*may/i);
  });
});
