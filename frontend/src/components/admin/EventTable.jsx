// Renders manageable event records and event management actions.
import { Link } from 'react-router-dom';
import {
  getAvailableSeats,
  getEventCode,
} from '../../utils/eventFormatters.js';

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

function EventActions({ event, onAddSeats, onDelete }) {
  const eventName = event.title || event.name || 'Untitled event';

  return (
    <div className="event-actions">
      <Link
        aria-label={`Edit ${eventName}`}
        to={`/admin/events/${encodeURIComponent(event.id)}/edit`}
      >
        Edit
      </Link>
      <button
        aria-label={`Delete ${eventName}`}
        className="event-actions__delete"
        onClick={() => onDelete(event)}
        type="button"
      >
        Delete
      </button>
      <button
        aria-label={`Add seats to ${eventName}`}
        onClick={() => onAddSeats(event)}
        type="button"
      >
        Add Seats
      </button>
    </div>
  );
}

export default function EventTable({ events, onAddSeats, onDelete }) {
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
            <th scope="col">Ticket Price (₹)</th>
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
                <td>₹{formatPrice(event.ticket_price)}</td>
                <td>{event.capacity ?? '—'}</td>
                <td>{getAvailableSeats(event)}</td>
                <td>
                  <span
                    className={`event-status${event.is_available ? ' is-available' : ' is-unavailable'}`}
                  >
                    {event.is_available ? 'Available' : 'Unavailable'}
                  </span>
                  {event.is_published && (
                    <span className="event-publication">Published</span>
                  )}
                </td>
                <td>
                  <EventActions
                    event={event}
                    onAddSeats={onAddSeats}
                    onDelete={onDelete}
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
