// Provides display formatting shared by event search and the event table.
export function getEventCode(event) {
  // The current events schema has no event_code column, so derive a stable display code.
  return (
    event.event_code ||
    event.eventCode ||
    `EVT-${String(event.id).padStart(6, '0')}`
  );
}

export function getAvailableSeats(event) {
  const capacity = Number(event.capacity);
  const sold = Number(event.tickets_sold || 0);
  if (!Number.isFinite(capacity) || !Number.isFinite(sold)) {
    return '—';
  }
  return Math.max(capacity - sold, 0);
}
