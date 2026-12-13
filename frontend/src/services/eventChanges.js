const EVENT_DATA_CHANGED = 'event-data-changed';
const CHANNEL_NAME = 'event-ticket-booking-updates';

function openChannel() {
  if (typeof window.BroadcastChannel !== 'function') {
    return null;
  }
  try {
    return new window.BroadcastChannel(CHANNEL_NAME);
  } catch (error) {
    console.warn('Cross-tab event updates are unavailable:', error);
    return null;
  }
}

export function notifyEventDataChanged() {
  window.dispatchEvent(new Event(EVENT_DATA_CHANGED));
  const channel = openChannel();
  if (channel) {
    try {
      channel.postMessage('changed');
    } catch (error) {
      console.warn('Could not notify other tabs of an event update:', error);
    } finally {
      channel.close();
    }
  }
}

export function subscribeToEventChanges(callback) {
  window.addEventListener(EVENT_DATA_CHANGED, callback);
  const channel = openChannel();
  if (channel) {
    channel.onmessage = callback;
  }
  return () => {
    window.removeEventListener(EVENT_DATA_CHANGED, callback);
    channel?.close();
  };
}
