// Requests admin-only event data through the shared credentialed API client.
import { apiRequest } from './apiClient.js';

export async function listAdminEvents() {
  const result = await apiRequest('/api/events/admin');
  if (!Array.isArray(result?.events)) {
    throw new Error('The event listing response was invalid.');
  }
  return result.events;
}

export async function createAdminEvent(eventData) {
  return apiRequest('/api/events', {
    method: 'POST',
    body: eventData,
  });
}

export async function updateAdminEvent(eventId, eventData) {
  return apiRequest(`/api/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: eventData,
  });
}

export async function deleteAdminEvent(eventId) {
  return apiRequest(`/api/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}

export async function addAdminEventSeats(eventId, seats) {
  return apiRequest(
    `/api/events/${encodeURIComponent(eventId)}/add-seats`,
    {
      method: 'POST',
      body: { seats },
    },
  );
}
