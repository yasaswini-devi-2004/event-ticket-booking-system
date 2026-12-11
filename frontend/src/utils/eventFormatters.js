// Provides display formatting shared by event search and the event table.
export function getEventCode(event) {
  // The current events schema has no event_code column, so derive a stable display code.
  return (
    event.event_code ||
    event.eventCode ||
    `EVT-${String(event.id).padStart(6, '0')}`
  );
}
