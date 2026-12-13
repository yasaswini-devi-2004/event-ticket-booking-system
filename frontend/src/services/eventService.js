// Requests public and admin event data through the shared credentialed client.
import { apiRequest } from './apiClient.js';
import { notifyEventDataChanged } from './eventChanges.js';

let publishedEventsRequest;
const publishedEventRequests = new Map();
const EVENT_LIST_TIMEOUT_MS = 15_000;

function requestEventList(path) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), EVENT_LIST_TIMEOUT_MS);
  return apiRequest(path, { cache: 'no-store', signal: controller.signal })
    .catch((error) => {
      if (controller.signal.aborted) {
        throw new Error('Loading events timed out. Please try again.');
      }
      throw error;
    })
    .finally(() => clearTimeout(timeout));
}

export function listPublishedEvents({ fresh = false } = {}) {
  if (fresh) {
    publishedEventsRequest = undefined;
  }
  if (!publishedEventsRequest) {
    const request = requestEventList('/api/events')
      .then((result) => {
        if (!Array.isArray(result?.events)) {
          throw new Error('The public event listing response was invalid.');
        }
        return result.events;
      })
      .finally(() => {
        if (publishedEventsRequest === request) {
          publishedEventsRequest = undefined;
        }
      });
    publishedEventsRequest = request;
  }

  return publishedEventsRequest;
}

export function getPublishedEvent(eventId) {
  const key = String(eventId);
  if (!publishedEventRequests.has(key)) {
    const request = apiRequest(`/api/events/${encodeURIComponent(key)}`)
      .then((result) => {
        if (!result?.event || typeof result.event !== 'object') {
          throw new Error('The event details response was invalid.');
        }
        return result.event;
      })
      .finally(() => {
        if (publishedEventRequests.get(key) === request) {
          publishedEventRequests.delete(key);
        }
      });
    publishedEventRequests.set(key, request);
  }

  return publishedEventRequests.get(key);
}

export async function listAdminEvents() {
  const result = await requestEventList('/api/events/admin');
  if (!Array.isArray(result?.events)) {
    throw new Error('The event listing response was invalid.');
  }
  return result.events;
}

async function mutateEvent(path, options) {
  const result = await apiRequest(path, options);
  publishedEventsRequest = undefined;
  publishedEventRequests.clear();
  notifyEventDataChanged();
  return result;
}

export async function createAdminEvent(eventData) {
  return mutateEvent('/api/events', {
    method: 'POST',
    body: eventData,
  });
}

export async function uploadAdminEventPoster(file) {
  return apiRequest('/api/events/poster', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  });
}

export async function updateAdminEvent(eventId, eventData) {
  return mutateEvent(`/api/events/${encodeURIComponent(eventId)}`, {
    method: 'PATCH',
    body: eventData,
  });
}

export async function deleteAdminEvent(eventId) {
  return mutateEvent(`/api/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}

export async function addAdminEventSeats(eventId, seats) {
  return mutateEvent(
    `/api/events/${encodeURIComponent(eventId)}/add-seats`,
    {
      method: 'POST',
      body: { seats },
    },
  );
}
