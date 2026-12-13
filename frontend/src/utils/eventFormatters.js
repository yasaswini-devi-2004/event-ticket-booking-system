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
  if (
    event.capacity === null || event.capacity === undefined || event.capacity === '' ||
    event.tickets_sold === null || event.tickets_sold === undefined || event.tickets_sold === ''
  ) {
    return '—';
  }
  const capacity = Number(event.capacity);
  const sold = Number(event.tickets_sold);
  if (
    !Number.isSafeInteger(capacity) || !Number.isSafeInteger(sold) ||
    capacity < 0 || sold < 0 || sold > capacity
  ) {
    return '—';
  }
  return capacity - sold;
}

export function formatEventDateTime(value) {
  if (!value) {
    return '—';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function formatTicketPrice(value) {
  if (value === null || value === undefined || value === '') {
    return '—';
  }

  const price = Number(value);
  return Number.isFinite(price)
    ? new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
      }).format(price)
    : '—';
}

export function priceInPaise(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const parts = /^(\d+)(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!parts) {
    return null;
  }
  return BigInt(parts[1]) * 100n + BigInt((parts[2] || '').padEnd(2, '0'));
}

export function formatTotalInPaise(price, quantity) {
  const total = price * BigInt(quantity);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  })
    .formatToParts(total / 100n)
    .map((part) =>
      part.type === 'fraction'
        ? String(total % 100n).padStart(2, '0')
        : part.value,
    )
    .join('');
}

export function getUpcomingEvents(events, now = new Date()) {
  const nowTime = now.getTime();

  return events
    .filter((event) => {
      const startTime = new Date(event.starts_at).getTime();
      const availableSeats = getAvailableSeats(event);
      const eligible = (
        event.is_published === true &&
        event.is_available === true &&
        (event.deleted_at === null || event.deleted_at === undefined) &&
        Number.isFinite(startTime) &&
        startTime > nowTime
      );
      if (eligible && typeof availableSeats !== 'number') {
        throw new Error('Event availability is invalid. Please try again.');
      }
      return eligible && availableSeats > 0;
    })
    .sort(
      (first, second) =>
        new Date(first.starts_at).getTime() -
        new Date(second.starts_at).getTime(),
    );
}
