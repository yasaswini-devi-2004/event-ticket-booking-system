// Displays a published event using the public event details endpoint.
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import EventPoster from '../../components/user/EventPoster.jsx';
import UserDialog from '../../components/user/UserDialog.jsx';
import { ApiError } from '../../services/apiClient.js';
import { createBooking } from '../../services/bookingService.js';
import { getPublishedEvent } from '../../services/eventService.js';
import {
  formatEventDateTime,
  formatTicketPrice,
  formatTotalInPaise,
  getAvailableSeats,
  priceInPaise,
} from '../../utils/eventFormatters.js';

function BookingDialog({
  event,
  quantity,
  total,
  booking,
  pending,
  error,
  outcomeUnknown,
  needsRefresh,
  canBook,
  onClose,
  onConfirm,
  onRefresh,
}) {
  return (
    <UserDialog onClose={onClose} pending={pending} titleId="booking-dialog-title">
        {booking ? (
          <>
            <p className="user-page__eyebrow">YOUR TICKETS</p>
            <h2 id="booking-dialog-title">Booking confirmed</h2>
            <div className="user-booking-dialog__confirmation">
              <div className="user-booking-dialog__poster">
                <EventPoster
                  eventName={event.title || 'Event'}
                  loading="eager"
                  posterUrl={event.poster_url}
                />
              </div>
              <div>
                <h3>{event.title}</h3>
                <dl className="user-booking-dialog__facts">
                  <div><dt>Booking ID</dt><dd>{booking.id}</dd></div>
                  <div><dt>Tickets</dt><dd>{booking.quantity}</dd></div>
                  <div><dt>Event date</dt><dd>{formatEventDateTime(event.starts_at)}</dd></div>
                  <div><dt>Venue</dt><dd>{event.venue || 'Venue unavailable'}</dd></div>
                  <div><dt>Ticket price</dt><dd>{formatTicketPrice(booking.unit_price)}</dd></div>
                  <div>
                    <dt>Total amount</dt>
                    <dd>{formatTotalInPaise(priceInPaise(booking.total_price), 1)}</dd>
                  </div>
                  <div>
                    <dt>Booking date</dt>
                    <dd>
                      <time dateTime={booking.created_at}>
                        {formatEventDateTime(booking.created_at)}
                      </time>
                    </dd>
                  </div>
                  <div><dt>Status</dt><dd>Confirmed</dd></div>
                </dl>
              </div>
            </div>
            <p className="user-booking-dialog__hint">Your tickets are booked.</p>
            <div className="user-booking-dialog__actions">
              <button onClick={onClose} type="button">Close</button>
              <Link to="/dashboard">Browse Events</Link>
            </div>
          </>
        ) : (
          <>
            <p className="user-page__eyebrow">REVIEW YOUR ORDER</p>
            <h2 id="booking-dialog-title">Confirm booking</h2>
            <div className="user-booking-dialog__confirmation">
              <div className="user-booking-dialog__poster">
                <EventPoster eventName={event.title || 'Event'} posterUrl={event.poster_url} />
              </div>
              <dl className="user-booking-dialog__facts">
                <div><dt>Date</dt><dd>{formatEventDateTime(event.starts_at)}</dd></div>
                <div><dt>Venue</dt><dd>{event.venue || 'Venue unavailable'}</dd></div>
                <div><dt>Ticket price</dt><dd>{formatTicketPrice(event.ticket_price)}</dd></div>
              </dl>
            </div>
            <p className="user-booking-dialog__summary">{event.title}</p>
            <p className="user-booking-dialog__summary">
              {quantity} {quantity === 1 ? 'ticket' : 'tickets'} · {total}
            </p>
            <p className="user-booking-dialog__hint">
              The final price and availability are checked when you confirm.
            </p>
            {!canBook && (
              <p className="user-booking-dialog__error">
                This event is no longer available for booking.
              </p>
            )}
            {error && (
              <div className="user-booking-dialog__error" role="alert">
                <p>{error.message}</p>
                {error.status === 401 && <Link to="/login">Sign in</Link>}
              </div>
            )}
            {pending && <p role="status">Booking your tickets…</p>}
            <div className="user-booking-dialog__actions">
              <button disabled={pending} onClick={onClose} type="button">Cancel</button>
              {needsRefresh && (
                <button disabled={pending} onClick={onRefresh} type="button">
                  Refresh event details
                </button>
              )}
              <button
                className="user-booking-dialog__primary"
                disabled={pending || Boolean(error) || outcomeUnknown || needsRefresh || !canBook}
                onClick={onConfirm}
                type="button"
              >
                Confirm booking
              </button>
            </div>
          </>
        )}
    </UserDialog>
  );
}

function TicketEstimate({ event, onRefresh, onRefreshAvailability }) {
  const [quantity, setQuantity] = useState(1);
  const [now, setNow] = useState(() => Date.now());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [booking, setBooking] = useState(null);
  const [bookingError, setBookingError] = useState(null);
  const [refreshError, setRefreshError] = useState(false);
  const submitting = useRef(false);
  const seats = getAvailableSeats(event);
  const seatCountIsValid = Number.isSafeInteger(seats) && seats >= 0;
  const selectedQuantity = seatCountIsValid && seats > 0
    ? Math.min(quantity, seats)
    : 0;
  const price = priceInPaise(event.ticket_price);
  const startTime = event.starts_at ? Date.parse(event.starts_at) : Number.NaN;
  const hasStarted = Number.isFinite(startTime) && startTime <= now;
  const soldOut = seatCountIsValid && seats === 0;
  const canBook =
    event.is_available === true &&
    seatCountIsValid &&
    seats > 0 &&
    Number.isFinite(startTime) &&
    !hasStarted &&
    price !== null;
  const outcomeUnknown = bookingError?.outcomeUnknown === true;
  const needsRefresh = bookingError?.status === 404 || bookingError?.status === 409;

  async function submitBooking() {
    if (submitting.current || !canBook || booking || outcomeUnknown || needsRefresh) {
      return;
    }

    submitting.current = true;
    setPending(true);
    setBookingError(null);
    try {
      const savedBooking = await createBooking({
        eventId: event.id,
        quantity: selectedQuantity,
      });
      setBooking(savedBooking);
      onRefreshAvailability().catch(() => setRefreshError(true));
    } catch (requestError) {
      const status = requestError instanceof ApiError ? requestError.status : null;
      const unknown = status === null || status === 408 || status >= 500;
      setBookingError({
        status,
        outcomeUnknown: unknown,
        message: unknown
          ? 'We could not confirm whether your booking was created. Check with an administrator before trying again.'
          : status === 401
            ? 'Your session has expired. Please sign in again.'
            : requestError.message,
      });
    } finally {
      setPending(false);
    }
  }

  function closeDialog() {
    if (pending || (submitting.current && !bookingError && !booking)) {
      return;
    }
    setDialogOpen(false);
    if (!outcomeUnknown && !needsRefresh) {
      setBookingError(null);
      if (!booking) {
        submitting.current = false;
      }
    }
  }

  useEffect(() => {
    if (!Number.isFinite(startTime) || startTime <= now) {
      return undefined;
    }

    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.min(startTime - now, 2147483647),
    );
    return () => clearTimeout(timer);
  }, [startTime, now]);

  let unavailableMessage = '';
  if (soldOut) {
    unavailableMessage = 'This event is sold out.';
  } else if (hasStarted) {
    unavailableMessage = 'This event has already started.';
  } else if (!canBook) {
    unavailableMessage = 'Booking is currently unavailable for this event.';
  }

  return (
    <section aria-labelledby="ticket-estimate-title" className="user-event-booking">
      <div className="user-event-booking__heading">
        <div>
          <p className="user-page__eyebrow">PLAN YOUR VISIT</p>
          <h2 id="ticket-estimate-title">Tickets</h2>
        </div>
        <span className="user-event-booking__availability">
          {seatCountIsValid ? `${seats} seats available` : 'Availability unavailable'}
        </span>
      </div>

      <div className="user-event-booking__quantity-row">
        <div>
          <strong>Ticket quantity</strong>
          <p>Select up to the number of seats available.</p>
        </div>
        <div
          aria-label="Ticket quantity"
          className="user-event-booking__quantity"
          role="group"
        >
          <button
            aria-label="Decrease ticket quantity"
            disabled={!canBook || Boolean(booking) || selectedQuantity <= 1}
            onClick={() => setQuantity(selectedQuantity - 1)}
            type="button"
          >
            −
          </button>
          <span aria-live="polite">{selectedQuantity || '—'}</span>
          <button
            aria-label="Increase ticket quantity"
            disabled={!canBook || Boolean(booking) || selectedQuantity >= seats}
            onClick={() => setQuantity(selectedQuantity + 1)}
            type="button"
          >
            +
          </button>
        </div>
      </div>

      <div className="user-event-booking__total">
        <span>Estimated total</span>
        <strong>
          {price !== null && selectedQuantity > 0
            ? formatTotalInPaise(price, selectedQuantity)
            : '—'}
        </strong>
      </div>
      {unavailableMessage && (
        <p className="user-event-booking__notice">{unavailableMessage}</p>
      )}
      {refreshError && (
        <p className="user-event-booking__notice" role="status">
          Booking confirmed, but availability could not be refreshed. Reload the page to see the latest seats.
        </p>
      )}
      {!dialogOpen && (outcomeUnknown || needsRefresh) && (
        <div className="user-event-booking__notice" role="alert">
          <p>{bookingError.message}</p>
          {needsRefresh && (
            <button onClick={onRefresh} type="button">Refresh event details</button>
          )}
        </div>
      )}
      <button
        className="user-event-booking__submit"
        disabled={!booking && (!canBook || pending || outcomeUnknown || needsRefresh)}
        onClick={() => setDialogOpen(true)}
        type="button"
      >
        {booking ? 'View booking confirmation' : 'Book Tickets'}
      </button>
      {dialogOpen && (
        <BookingDialog
          booking={booking}
          canBook={canBook}
          error={bookingError}
          event={event}
          key={booking ? 'confirmed' : 'confirm'}
          needsRefresh={needsRefresh}
          onClose={closeDialog}
          onConfirm={submitBooking}
          onRefresh={onRefresh}
          outcomeUnknown={outcomeUnknown}
          pending={pending}
          quantity={selectedQuantity}
          total={price !== null ? formatTotalInPaise(price, selectedQuantity) : '—'}
        />
      )}
    </section>
  );
}

export default function EventDetails() {
  const { eventId } = useParams();
  const [retryCount, setRetryCount] = useState(0);
  const requestKey = `${eventId}:${retryCount}`;
  const [request, setRequest] = useState({
    key: '',
    status: 'loading',
    event: null,
    error: '',
  });
  const currentRequest =
    request.key === requestKey
      ? request
      : { status: 'loading', event: null, error: '' };
  const { event, status, error } = currentRequest;

  useEffect(() => {
    let isCurrent = true;

    getPublishedEvent(eventId)
      .then((result) => {
        if (isCurrent) {
          setRequest({
            key: requestKey,
            status: 'success',
            event: result,
            error: '',
          });
        }
      })
      .catch((requestError) => {
        if (isCurrent) {
          setRequest({
            key: requestKey,
            status: requestError?.status === 404 ? 'not-found' : 'error',
            event: null,
            error:
              requestError instanceof Error
                ? requestError.message
                : 'Please try again.',
          });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [eventId, requestKey]);

  return (
    <section aria-label="Event details" className="user-page">
      <Link className="user-event-details__back" to="/dashboard">
        <span aria-hidden="true">←</span>
        Back to Browse Events
      </Link>

      {status === 'loading' && (
        <p className="user-events__message" role="status">
          Loading event details…
        </p>
      )}

      {status === 'error' && (
        <div className="user-events__message user-events__message--error">
          <p role="alert">
            Could not load this event. {error || 'Please try again.'}
          </p>
          <button
            onClick={() => {
              setRetryCount((count) => count + 1);
            }}
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      {status === 'not-found' && (
        <div className="user-events__message user-events__message--error">
          <p role="alert">Event not found. It may no longer be available.</p>
        </div>
      )}

      {status === 'success' && event && (
        <article className="user-event-details">
          <div className="user-event-details__poster">
            <EventPoster
              eventName={event.title || 'Event'}
              loading="eager"
              posterUrl={event.poster_url}
            />
          </div>
          <div className="user-event-details__content">
            <p className="user-event-details__category">
              {event.category || 'Upcoming event'}
            </p>
            <h1 id="event-details-title">{event.title}</h1>
            <p className="user-event-details__description">
              {event.description || 'Event details will be announced soon.'}
            </p>
            <dl className="user-event-details__facts">
              <div>
                <dt>Date &amp; time</dt>
                <dd>
                  <time dateTime={event.starts_at}>
                    {formatEventDateTime(event.starts_at)}
                  </time>
                  {event.ends_at && (
                    <>
                      <span aria-hidden="true"> – </span>
                      <time dateTime={event.ends_at}>
                        {formatEventDateTime(event.ends_at)}
                      </time>
                    </>
                  )}
                </dd>
              </div>
              <div>
                <dt>Venue</dt>
                <dd>{event.venue || 'Venue to be announced'}</dd>
              </div>
              <div>
                <dt>Available seats</dt>
                <dd>{getAvailableSeats(event)}</dd>
              </div>
              <div>
                <dt>Ticket price</dt>
                <dd>{formatTicketPrice(event.ticket_price)}</dd>
              </div>
            </dl>
            <TicketEstimate
              event={event}
              key={eventId}
              onRefresh={() => setRetryCount((count) => count + 1)}
              onRefreshAvailability={async () => {
                const refreshedEvent = await getPublishedEvent(eventId);
                setRequest((current) =>
                  current.key === requestKey && current.status === 'success'
                    ? { ...current, event: refreshedEvent }
                    : current,
                );
              }}
            />
          </div>
        </article>
      )}
    </section>
  );
}
