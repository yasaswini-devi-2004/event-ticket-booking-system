// Uses the shared API client for the signed-in user's bookings.
import { apiRequest } from './apiClient.js';
import { notifyEventDataChanged } from './eventChanges.js';

export async function listMyBookings() {
  const result = await apiRequest('/api/bookings/me');
  if (
    !Array.isArray(result?.bookings) ||
    result.bookings.some((booking) => !booking || typeof booking !== 'object' || booking.id == null)
  ) {
    throw new Error('The booking history response was invalid.');
  }
  return result.bookings;
}

export async function cancelBooking(bookingId) {
  const result = await apiRequest(
    `/api/bookings/${encodeURIComponent(String(bookingId))}/cancel`,
    { method: 'POST' },
  );
  notifyEventDataChanged();
  if (String(result?.booking?.id) !== String(bookingId) || result?.booking?.status !== 'CANCELLED') {
    throw new Error('The cancellation may have succeeded, but its response was incomplete.');
  }
  return result.booking;
}

export async function createBooking({ eventId, quantity }) {
  const result = await apiRequest('/api/bookings', {
    method: 'POST',
    body: { eventId, quantity },
  });
  notifyEventDataChanged();
  const booking = result?.booking;
  const id = booking?.id;
  const validId =
    (typeof id === 'string' && /^[1-9]\d*$/.test(id)) ||
    (Number.isSafeInteger(id) && id > 0);

  if (
    !validId ||
    String(booking.event_id) !== String(eventId) ||
    booking.quantity !== quantity ||
    booking.status !== 'CONFIRMED' ||
    !/^\d+(?:\.\d{1,2})?$/.test(String(booking.total_price)) ||
    typeof booking.created_at !== 'string' ||
    !Number.isFinite(Date.parse(booking.created_at))
  ) {
    throw new Error('The booking may have been created, but its response was incomplete.');
  }

  return booking;
}
