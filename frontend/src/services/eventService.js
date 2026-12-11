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
