// Loads and filters manageable events without duplicating API request logic.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import EventTable from '../../components/admin/EventTable.jsx';
import useEventRefresh from '../../hooks/useEventRefresh.js';
import {
  addAdminEventSeats,
  deleteAdminEvent,
  listAdminEvents,
} from '../../services/eventService.js';
import {
  getAvailableSeats,
  getEventCode,
} from '../../utils/eventFormatters.js';
import './ManageEvents.css';

const SUCCESS_MESSAGE_DURATION_MS = 7000;

function getCategory(event) {
  return event.category?.trim() || 'Uncategorized';
}

function getPreviewCapacity(event, seatsToAdd) {
  const capacity = Number(event.capacity);
  if (!Number.isSafeInteger(capacity)) {
    return '—';
  }

  const additionalSeats = Number(seatsToAdd);
  return (
    capacity +
    (Number.isSafeInteger(additionalSeats) && additionalSeats > 0
      ? additionalSeats
      : 0)
  );
}

export default function ManageEvents() {
  const location = useLocation();
  const {
    refreshKey, refresh, refreshPending, startRequest, finishRequest,
  } = useEventRefresh();
  const [events, setEvents] = useState([]);
  const [successMessage, setSuccessMessage] = useState(
    () => location.state?.success || '',
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleteCandidate, setDeleteCandidate] = useState(null);
  const [deleteError, setDeleteError] = useState('');
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteInProgress = useRef(false);
  const [seatsCandidate, setSeatsCandidate] = useState(null);
  const [seatsToAdd, setSeatsToAdd] = useState('');
  const [seatsError, setSeatsError] = useState('');
  const [seatsRequireLogin, setSeatsRequireLogin] = useState(false);
  const [isAddingSeats, setIsAddingSeats] = useState(false);
  const addSeatsInProgress = useRef(false);

  useEffect(() => {
    let active = true;

    Promise.resolve()
      .then(() => {
        if (!active) return null;
        startRequest();
        return listAdminEvents();
      })
      .then((result) => {
        if (active && !refreshPending.current) {
          setEvents(result);
          setError('');
        }
      })
      .catch((requestError) => {
        if (active && !refreshPending.current) {
          setError(
            requestError instanceof Error && requestError.message
              ? requestError.message
              : 'Unable to load events.',
          );
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
          finishRequest();
        }
      });

    return () => {
      active = false;
    };
  }, [refreshKey, refreshPending, startRequest, finishRequest]);

  useEffect(() => {
    if (!successMessage) {
      return undefined;
    }

    const timeoutId = window.setTimeout(
      () => setSuccessMessage(''),
      SUCCESS_MESSAGE_DURATION_MS,
    );
    return () => window.clearTimeout(timeoutId);
  }, [successMessage]);

  const requestDelete = (event) => {
    setDeleteCandidate(event);
    setDeleteError('');
    setSuccessMessage('');
  };

  const requestAddSeats = (event) => {
    setSeatsCandidate(event);
    setSeatsToAdd('');
    setSeatsError('');
    setSeatsRequireLogin(false);
    setSuccessMessage('');
  };

  const confirmDelete = async () => {
    if (!deleteCandidate || deleteInProgress.current) {
      return;
    }

    const event = deleteCandidate;
    const eventName = event.title || event.name || 'Untitled event';
    deleteInProgress.current = true;
    setIsDeleting(true);
    setDeleteError('');

    try {
      await deleteAdminEvent(event.id);
      setEvents((current) => current.filter((item) => String(item.id) !== String(event.id)));
      setDeleteCandidate(null);
      setSuccessMessage(`${eventName} was deleted successfully.`);
      setError('');
      refresh();
    } catch (requestError) {
      setDeleteError(
        requestError instanceof Error && requestError.message
          ? requestError.message
          : `Unable to delete ${eventName}. Please try again.`,
      );
    } finally {
      deleteInProgress.current = false;
      setIsDeleting(false);
    }
  };

  const cancelDelete = () => {
    if (deleteInProgress.current) {
      return;
    }
    setDeleteCandidate(null);
    setDeleteError('');
  };

  const confirmAddSeats = async () => {
    if (!seatsCandidate || addSeatsInProgress.current) {
      return;
    }

    const seats = Number(seatsToAdd);
    if (!Number.isSafeInteger(seats) || seats < 1 || seats > 2147483647) {
      setSeatsError('Enter a positive whole number of seats.');
      return;
    }

    const event = seatsCandidate;
    const eventName = event.title || event.name || 'Untitled event';
    addSeatsInProgress.current = true;
    setIsAddingSeats(true);
    setSeatsError('');
    setSeatsRequireLogin(false);

    try {
      const result = await addAdminEventSeats(event.id, seats);
      if (!result?.event || String(result.event.id) !== String(event.id)) {
        throw new Error('Seats may have been added, but the updated event could not be verified. Refresh the event list before retrying.');
      }
      setEvents((current) =>
        current.map((item) => String(item.id) === String(event.id) ? result.event : item),
      );
      setSeatsCandidate(null);
      setSeatsToAdd('');
      setSuccessMessage(
        `${seats} ${seats === 1 ? 'seat' : 'seats'} added to ${eventName} successfully.`,
      );
      setError('');
      refresh();
    } catch (requestError) {
      const sessionExpired = requestError?.status === 401;
      setSeatsRequireLogin(sessionExpired);
      setSeatsError(
        sessionExpired
          ? 'Your session is no longer valid. Please log in again to continue.'
          : requestError instanceof Error && requestError.message
          ? requestError.message
          : `Unable to add seats to ${eventName}. Please try again.`,
      );
    } finally {
      addSeatsInProgress.current = false;
      setIsAddingSeats(false);
    }
  };

  const cancelAddSeats = () => {
    if (addSeatsInProgress.current) {
      return;
    }
    setSeatsCandidate(null);
    setSeatsToAdd('');
    setSeatsError('');
    setSeatsRequireLogin(false);
  };

  const categories = useMemo(
    () =>
      [...new Set(events.map(getCategory))].sort((first, second) =>
        first.localeCompare(second),
      ),
    [events],
  );

  const filteredEvents = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase();
    return events.filter((event) => {
      const eventName = (event.title || event.name || '').toLocaleLowerCase();
      const eventCode = getEventCode(event).toLocaleLowerCase();
      const matchesSearch =
        !query || eventName.includes(query) || eventCode.includes(query);
      const matchesCategory =
        selectedCategory === 'all' || getCategory(event) === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [events, searchTerm, selectedCategory]);

  return (
    <main aria-labelledby="manage-events-title" className="manage-events">
      <header className="manage-events__heading">
        <div>
          <p className="admin-eyebrow">EVENT WORKSPACE</p>
          <h1 id="manage-events-title">Manage Events</h1>
          <p>Review event details, availability, and ticket capacity.</p>
        </div>
        <Link
          className="manage-events__create tw-admin-control shadow-md hover:-translate-y-0.5 hover:shadow-lg"
          to="/admin/events/new"
        >
          Create Event
        </Link>
      </header>

      {successMessage && (
        <p className="manage-events__toast" role="status">
          {successMessage}
        </p>
      )}

      {loading && (
        <p className="manage-events__state" role="status">
          Loading events…
        </p>
      )}

      {!loading && error && (
        <div className="manage-events__error" role="alert">
          <p>{error}</p>
          <button
            onClick={() => {
              setLoading(true);
              setError('');
              refresh();
            }}
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && events.length === 0 && (
        <section className="manage-events__empty">
          <h2>No events have been added yet</h2>
          <p>Create an event to begin building your event list.</p>
          <Link to="/admin/events/new">Create your first event</Link>
        </section>
      )}

      {!loading && !error && events.length > 0 && (
        <>
          <div className="manage-events__toolbar">
            <label>
              <span>Search events</span>
              <input
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search by name or event code"
                type="search"
                value={searchTerm}
              />
            </label>
            <label>
              <span>Category</span>
              <select
                onChange={(event) => setSelectedCategory(event.target.value)}
                value={selectedCategory}
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <p aria-live="polite" className="manage-events__count">
              {filteredEvents.length}{' '}
              {filteredEvents.length === 1 ? 'event' : 'events'}
            </p>
          </div>

          {filteredEvents.length > 0 ? (
            <EventTable
              events={filteredEvents}
              onAddSeats={requestAddSeats}
              onDelete={requestDelete}
            />
          ) : (
            <p className="manage-events__no-results" role="status">
              No events match your filters.
            </p>
          )}
        </>
      )}

      {deleteCandidate && (
        <div className="manage-events__dialog-backdrop">
          <section
            aria-labelledby="delete-event-title"
            aria-modal="true"
            aria-busy={isDeleting}
            className="manage-events__dialog"
            role="dialog"
          >
            <h2 id="delete-event-title">Delete event?</h2>
            <p>
              Are you sure you want to delete “
              {deleteCandidate.title || deleteCandidate.name || 'Untitled event'}
              ”? It will be removed from event listings, but existing bookings
              will be kept.
            </p>
            {deleteError && (
              <p className="manage-events__dialog-error" role="alert">
                {deleteError}
              </p>
            )}
            <div className="manage-events__dialog-actions">
              <button
                disabled={isDeleting}
                onClick={cancelDelete}
                type="button"
              >
                Cancel
              </button>
              <button
                className="is-destructive"
                disabled={isDeleting}
                onClick={confirmDelete}
                type="button"
              >
                {isDeleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </section>
        </div>
      )}

      {seatsCandidate && (
        <div className="manage-events__dialog-backdrop">
          <section
            aria-labelledby="add-seats-title"
            aria-modal="true"
            aria-busy={isAddingSeats}
            className="manage-events__dialog"
            role="dialog"
          >
            <h2 id="add-seats-title">
              Add seats to{' '}
              {seatsCandidate.title || seatsCandidate.name || 'Untitled event'}
            </h2>
            <p>Add capacity without changing the number of tickets sold.</p>
            <dl className="manage-events__seat-summary">
              <div>
                <dt>Current total capacity</dt>
                <dd>{seatsCandidate.capacity ?? '—'}</dd>
              </div>
              <div>
                <dt>Tickets sold</dt>
                <dd>{seatsCandidate.tickets_sold ?? 0}</dd>
              </div>
              <div>
                <dt>Available seats</dt>
                <dd>{getAvailableSeats(seatsCandidate)}</dd>
              </div>
              <div>
                <dt>New total capacity</dt>
                <dd aria-live="polite">
                  {getPreviewCapacity(seatsCandidate, seatsToAdd)}
                </dd>
              </div>
            </dl>
            <label className="manage-events__seat-input">
              Additional seats
              <input
                disabled={isAddingSeats}
                max="2147483647"
                min="1"
                onChange={(event) => {
                  setSeatsToAdd(event.target.value);
                  setSeatsError('');
                  setSeatsRequireLogin(false);
                }}
                step="1"
                type="number"
                value={seatsToAdd}
              />
            </label>
            {seatsError && (
              <p className="manage-events__dialog-error" role="alert">
                {seatsError}
                {seatsRequireLogin && (
                  <>
                    {' '}
                    <Link
                      state={{
                        message:
                          'Your session is no longer valid. Please sign in again.',
                      }}
                      to="/login"
                    >
                      Log in again
                    </Link>
                  </>
                )}
              </p>
            )}
            <div className="manage-events__dialog-actions">
              <button
                disabled={isAddingSeats}
                onClick={cancelAddSeats}
                type="button"
              >
                Cancel
              </button>
              <button
                className="is-primary"
                disabled={isAddingSeats}
                onClick={confirmAddSeats}
                type="button"
              >
                {isAddingSeats ? 'Adding…' : 'Add Seats'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
