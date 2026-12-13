// Displays the signed-in user's booking history as ticket cards.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import EventPoster from '../../components/user/EventPoster.jsx';
import UserDialog from '../../components/user/UserDialog.jsx';
import { useAuth } from '../../context/useAuth.js';
import { cancelBooking, listMyBookings } from '../../services/bookingService.js';
import {
  formatEventDateTime,
  formatTotalInPaise,
  priceInPaise,
} from '../../utils/eventFormatters.js';

function canCancel(booking, now) {
  const startsAt = booking.starts_at ? Date.parse(booking.starts_at) : NaN;
  return booking.status === 'CONFIRMED' && Number.isFinite(startsAt) && startsAt > now;
}

function BookingCard({ booking, now, onCancel, disabled }) {
  const amount = priceInPaise(booking.total_price);
  const status =
    booking.status === 'CONFIRMED' || booking.status === 'CANCELLED'
      ? booking.status
      : 'STATUS UNAVAILABLE';
  const statusClass =
    status === 'CONFIRMED' ? 'confirmed' : status === 'CANCELLED' ? 'cancelled' : 'unknown';

  return (
    <article aria-labelledby={`booking-${booking.id}`} className="user-ticket">
      <div className="user-ticket__poster">
        <EventPoster eventName={booking.title || 'Event'} posterUrl={booking.poster_url} />
      </div>
      <div className="user-ticket__content">
        <div className="user-ticket__heading">
          <div>
            <p className="user-ticket__category">{booking.category || 'Category unavailable'}</p>
            <h3 id={`booking-${booking.id}`}>{booking.title || 'Event unavailable'}</h3>
          </div>
          <span className={`user-ticket__status user-ticket__status--${statusClass}`}>
            {status}
          </span>
        </div>
        <dl className="user-ticket__event">
          <div><dt>Venue</dt><dd>{booking.venue || 'Venue unavailable'}</dd></div>
          <div>
            <dt>Event date &amp; time</dt>
            <dd><time dateTime={booking.starts_at}>{formatEventDateTime(booking.starts_at)}</time></dd>
          </div>
        </dl>
        <dl className="user-ticket__booking">
          <div><dt>Booking ID</dt><dd>{booking.id}</dd></div>
          <div><dt>Tickets</dt><dd>{booking.quantity}</dd></div>
          <div><dt>Total amount</dt><dd>{amount === null ? '—' : formatTotalInPaise(amount, 1)}</dd></div>
          <div>
            <dt>Booked on</dt>
            <dd><time dateTime={booking.created_at}>{formatEventDateTime(booking.created_at)}</time></dd>
          </div>
        </dl>
        <div className="user-ticket__actions">
          {booking.can_view_event === true && booking.event_id != null && (
            <Link className="user-ticket__link" to={`/dashboard/events/${encodeURIComponent(String(booking.event_id))}`}>
              View Event Details <span aria-hidden="true">→</span>
            </Link>
          )}
          {canCancel(booking, now) && (
            <button
              className="user-ticket__cancel"
              disabled={disabled}
              onClick={() => onCancel(booking)}
              type="button"
            >
              Cancel Booking
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

function LoadingBookings() {
  return (
    <div aria-label="Loading your bookings" className="user-bookings__loading" role="status">
      <span className="user-bookings__loading-text">Loading your bookings…</span>
      {[1, 2, 3].map((item) => (
        <div aria-hidden="true" className="user-bookings__skeleton" key={item}>
          <div />
          <div><span /><span /><span /></div>
        </div>
      ))}
    </div>
  );
}

function EmptyBookings() {
  return (
    <div className="user-bookings__empty">
      <span aria-hidden="true" className="user-bookings__empty-icon">
        <svg fill="none" viewBox="0 0 24 24">
          <path
            d="M4.5 8.5a2 2 0 0 0 0 4v3a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-3a2 2 0 0 0 0-4v-3a1 1 0 0 0-1-1h-13a1 1 0 0 0-1 1v3Zm7.5-2v11"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
          />
        </svg>
      </span>
      <h2>Your bookings will appear here</h2>
      <p>Browse events to find your next experience.</p>
      <Link to="/dashboard">Browse Events</Link>
    </div>
  );
}

function BookingHistory({ userId }) {
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState('');
  const [cancelError, setCancelError] = useState(null);
  const [refreshIssue, setRefreshIssue] = useState(null);
  const [notice, setNotice] = useState('');
  const actionInProgress = useRef(false);
  const mounted = useRef(false);
  const key = `${userId}:${attempt}`;
  const [request, setRequest] = useState({ key: '', status: 'loading', bookings: [] });
  const current = request.key === key ? request : { status: 'loading', bookings: [] };

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    if (userId === undefined || userId === null) {
      return undefined;
    }

    let active = true;
    listMyBookings()
      .then((bookings) => {
        if (active) {
          setRequest({ key, status: 'success', bookings });
          setNow(Date.now());
        }
      })
      .catch((error) => {
        if (active) {
          setRequest({
            key,
            status: 'error',
            bookings: [],
            error: error?.status === 401
              ? 'Your session has expired. Please sign in again.'
              : error instanceof Error ? error.message : 'Please try again.',
            unauthorized: error?.status === 401,
          });
        }
      });
    return () => { active = false; };
  }, [key, userId]);

  useEffect(() => {
    const nextStart = current.bookings.reduce(
      (next, booking) => canCancel(booking, now)
        ? Math.min(next, Date.parse(booking.starts_at))
        : next,
      Infinity,
    );
    const timer = Number.isFinite(nextStart)
      ? setTimeout(() => setNow(Date.now()), Math.min(nextStart - now, 2147483647))
      : null;
    const onFocus = () => setNow(Date.now());
    window.addEventListener('focus', onFocus);
    return () => {
      if (timer !== null) clearTimeout(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [current.bookings, now]);

  async function refreshHistory(context) {
    const bookings = await listMyBookings();
    if (!mounted.current) return null;
    const refreshed = bookings.find((item) => String(item.id) === String(context.bookingId));
    if (!refreshed || (context.confirmed && refreshed.status !== 'CANCELLED')) {
      throw new Error('The updated booking could not be verified in history.');
    }
    if (!context.confirmed && !['CONFIRMED', 'CANCELLED'].includes(refreshed.status)) {
      throw new Error('The booking status could not be verified.');
    }
    setRequest({ key, status: 'success', bookings });
    setNow(Date.now());
    return refreshed;
  }

  async function confirmCancellation() {
    if (actionInProgress.current || !selected || cancelError || !canCancel(selected, now)) {
      return;
    }
    if (!canCancel(selected, Date.now())) {
      setNow(Date.now());
      return;
    }
    actionInProgress.current = true;
    setBusy('cancelling');
    setNotice('');
    try {
      await cancelBooking(selected.id);
    } catch (error) {
      if (!mounted.current) return;
      const status = typeof error?.status === 'number' ? error.status : null;
      const unknown = status === null || status === 408 || status >= 500;
      setCancelError({
        status,
        needsRefresh: unknown || status === 404 || status === 409,
        message: unknown
          ? 'We could not confirm whether cancellation succeeded. Refresh your booking history before trying again.'
          : status === 401
            ? 'Your session has expired. Please sign in again.'
            : error.message,
      });
      setBusy('');
      actionInProgress.current = false;
      return;
    }

    if (!mounted.current) return;
    const context = { bookingId: selected.id, confirmed: true };
    setRequest((previous) => ({
      ...previous,
      bookings: previous.bookings.map((item) =>
        String(item.id) === String(selected.id) ? { ...item, status: 'CANCELLED' } : item,
      ),
    }));
    setSelected(null);
    setCancelError(null);
    setNotice('Booking successfully cancelled.');
    setBusy('refreshing');
    try {
      await refreshHistory(context);
      if (mounted.current) setRefreshIssue(null);
    } catch (error) {
      if (mounted.current) {
        setRefreshIssue({
          ...context,
          message: `Booking cancelled, but history could not be refreshed. ${error instanceof Error ? error.message : 'Please try again.'}`,
        });
      }
    } finally {
      if (mounted.current) setBusy('');
      actionInProgress.current = false;
    }
  }

  async function retryRefresh() {
    if (actionInProgress.current) {
      return;
    }
    const context = selected
      ? { bookingId: selected.id, confirmed: false }
      : refreshIssue;
    if (!context) {
      return;
    }
    actionInProgress.current = true;
    setBusy('refreshing');
    try {
      const refreshed = await refreshHistory(context);
      if (!mounted.current) return;
      if (!context.confirmed) {
        setNotice(refreshed.status === 'CANCELLED'
          ? 'Booking is cancelled.'
          : 'Booking remains confirmed.');
      }
      setRefreshIssue(null);
      setCancelError(null);
      setSelected(null);
    } catch (error) {
      if (!mounted.current) return;
      const message = error instanceof Error ? error.message : 'Please try again.';
      if (selected) {
        setCancelError((previous) => ({
          ...previous,
          needsRefresh: true,
          message: `Could not refresh booking history. ${message}`,
        }));
      } else {
        setRefreshIssue((previous) => ({
          ...previous,
          message: `${context.confirmed ? 'Booking cancelled, but history' : 'Booking history'} could not be refreshed. ${message}`,
        }));
      }
    } finally {
      if (mounted.current) setBusy('');
      actionInProgress.current = false;
    }
  }

  function closeDialog() {
    if (busy || actionInProgress.current) {
      return;
    }
    if (cancelError?.needsRefresh && selected) {
      setRefreshIssue({
        bookingId: selected.id,
        confirmed: false,
        message: 'Refresh booking history before attempting another cancellation.',
      });
    }
    setSelected(null);
    setCancelError(null);
  }

  const groups = [
    { key: 'upcoming', title: 'Upcoming bookings', bookings: [] },
    { key: 'past', title: 'Past bookings', bookings: [] },
    { key: 'cancelled', title: 'Cancelled bookings', bookings: [] },
    { key: 'other', title: 'Other bookings', bookings: [] },
  ];
  for (const booking of current.bookings) {
    const starts = booking.starts_at ? Date.parse(booking.starts_at) : NaN;
    const group =
      booking.status === 'CANCELLED' ? groups[2]
        : booking.status !== 'CONFIRMED' || !Number.isFinite(starts) ? groups[3]
          : starts > now ? groups[0] : groups[1];
    group.bookings.push(booking);
  }

  return (
    <section aria-labelledby="my-bookings-title" className="user-page user-bookings">
      <header className="user-page__heading">
        <p className="user-page__eyebrow">YOUR TICKETS</p>
        <h1 id="my-bookings-title">My Bookings</h1>
        <p>Keep your event plans and ticket details together.</p>
      </header>
      {current.status === 'loading' && <LoadingBookings />}
      {notice && <p className="user-bookings__notice" role="status">{notice}</p>}
      {refreshIssue && (
        <div className="user-events__message user-events__message--error">
          <p role="alert">{refreshIssue.message}</p>
          <button disabled={Boolean(busy)} onClick={retryRefresh} type="button">
            {busy === 'refreshing' ? 'Refreshing…' : 'Retry history refresh'}
          </button>
        </div>
      )}
      {current.status === 'error' && (
        <div className="user-events__message user-events__message--error">
          <p role="alert">Could not load your bookings. {current.error}</p>
          {current.unauthorized && <Link to="/login">Sign in</Link>}
          <button onClick={() => setAttempt((value) => value + 1)} type="button">Retry</button>
        </div>
      )}
      {current.status === 'success' && current.bookings.length === 0 && <EmptyBookings />}
      {current.status === 'success' && groups.map((group) => group.bookings.length > 0 && (
        <section aria-labelledby={`bookings-${group.key}`} className="user-bookings__group" key={group.key}>
          <div className="user-bookings__group-heading">
            <h2 id={`bookings-${group.key}`}>{group.title}</h2>
            <span>{group.bookings.length}</span>
          </div>
          <div className="user-bookings__list">
            {group.bookings.map((item) => (
              <BookingCard
                booking={item}
                disabled={Boolean(busy) || Boolean(refreshIssue)}
                key={item.id}
                now={now}
                onCancel={(itemToCancel) => {
                  if (actionInProgress.current || refreshIssue) return;
                  setNotice('');
                  setCancelError(null);
                  setSelected(itemToCancel);
                }}
              />
            ))}
          </div>
        </section>
      ))}
      {selected && (
        <UserDialog onClose={closeDialog} pending={Boolean(busy)} titleId="cancel-booking-title">
          <p className="user-page__eyebrow">YOUR TICKETS</p>
          <h2 id="cancel-booking-title">Cancel booking?</h2>
          <p className="user-booking-dialog__summary">{selected.title}</p>
          <p className="user-booking-dialog__hint">
            Cancel {selected.quantity} {selected.quantity === 1 ? 'ticket' : 'tickets'}?
            This cannot be undone.
          </p>
          {!canCancel(selected, now) && (
            <p className="user-booking-dialog__error">This event has already started.</p>
          )}
          {cancelError && (
            <div className="user-booking-dialog__error" role="alert">
              <p>{cancelError.message}</p>
              {cancelError.status === 401 && <Link to="/login">Sign in</Link>}
            </div>
          )}
          {busy && <p role="status">{busy === 'cancelling' ? 'Cancelling booking…' : 'Refreshing booking history…'}</p>}
          <div className="user-booking-dialog__actions">
            <button disabled={Boolean(busy)} onClick={closeDialog} type="button">Keep booking</button>
            {cancelError?.needsRefresh && (
              <button disabled={Boolean(busy)} onClick={retryRefresh} type="button">Refresh booking history</button>
            )}
            <button
              className="user-booking-dialog__primary"
              disabled={Boolean(busy) || Boolean(cancelError) || !canCancel(selected, now)}
              onClick={confirmCancellation}
              type="button"
            >
              Confirm cancellation
            </button>
          </div>
        </UserDialog>
      )}
    </section>
  );
}

export default function MyBookings() {
  const { user } = useAuth();
  return <BookingHistory key={user?.id ?? 'no-user'} userId={user?.id} />;
}
