// Renders manageable event records and clearly marked, not-yet-active actions.
import { getEventCode } from '../../utils/eventFormatters.js';

function formatDateTime(value) {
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

function formatPrice(value) {
  if (value === null || value === undefined || value === '') {
    return '—';
  }
  const price = Number(value);
  return Number.isFinite(price) ? price.toFixed(2) : '—';
}

function getAvailableSeats(event) {
  const capacity = Number(event.capacity);
  const sold = Number(event.tickets_sold || 0);
  if (!Number.isFinite(capacity) || !Number.isFinite(sold)) {
    return '—';
  }
  return Math.max(capacity - sold, 0);
}

function EventActions({ eventName }) {
  return (
    <div className="event-actions">
      <button
        aria-label={`Edit ${eventName}`}
        disabled
        title="Event editing is not available yet"
        type="button"
      >
        Edit
      </button>
      <button
        aria-label={`Delete ${eventName}`}
        className="event-actions__delete"
        disabled
        title="Event deletion is not available yet"
        type="button"
      >
        Delete
      </button>
      <button
        aria-label={`Add seats to ${eventName}`}
        disabled
        title="Adding seats is not available yet"
        type="button"
      >
        Add Seats
      </button>
    </div>
  );
}

export default function EventTable({ events }) {
  return (
    <div
      aria-label="Events table"
      className="events-table-scroll"
      role="region"
      tabIndex={0}
    >
      <table className="events-table">
        <caption className="visually-hidden">Manageable events</caption>
        <thead>
          <tr>
            <th scope="col">Event ID</th>
            <th scope="col">Event Code</th>
            <th scope="col">Event Name</th>
            <th scope="col">Venue</th>
            <th scope="col">Category</th>
            <th scope="col">Event Date and Time</th>
            <th scope="col">Ticket Price</th>
            <th scope="col">Total Seats</th>
            <th scope="col">Available Seats</th>
            <th scope="col">Availability</th>
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event) => {
            const eventName = event.title || event.name || 'Untitled event';
            const category = event.category || 'Uncategorized';
            const eventCode = getEventCode(event);

            return (
              <tr key={event.id}>
                <td>{event.id}</td>
                <td>
                  <span className="event-code">{eventCode}</span>
                </td>
                <th scope="row">{eventName}</th>
                <td>{event.venue || '—'}</td>
                <td>{category}</td>
                <td>
                  <span className="event-date">
                    <time dateTime={event.starts_at}>
                      {formatDateTime(event.starts_at)}
                    </time>
                    <span>to {formatDateTime(event.ends_at)}</span>
                  </span>
                </td>
                <td>{formatPrice(event.ticket_price)}</td>
                <td>{event.capacity ?? '—'}</td>
                <td>{getAvailableSeats(event)}</td>
                <td>
                  <span
                    className={`event-status${event.is_available ? ' is-available' : ' is-unavailable'}`}
                  >
                    {event.is_available ? 'Available' : 'Unavailable'}
                  </span>
                  <span className="event-publication">
                    {event.is_published ? 'Published' : 'Draft'}
                  </span>
                </td>
                <td>
                  <EventActions eventName={eventName} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
