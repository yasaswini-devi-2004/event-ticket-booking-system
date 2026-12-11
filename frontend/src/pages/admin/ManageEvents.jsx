// Loads and filters manageable events without duplicating API request logic.
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import EventTable from '../../components/admin/EventTable.jsx';
import { listAdminEvents } from '../../services/eventService.js';
import { getEventCode } from '../../utils/eventFormatters.js';
import './ManageEvents.css';

function getCategory(event) {
  return event.category?.trim() || 'Uncategorized';
}

export default function ManageEvents() {
  const location = useLocation();
  const [events, setEvents] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;

    listAdminEvents()
      .then((result) => {
        if (active) {
          setEvents(result);
        }
      })
      .catch((requestError) => {
        if (active) {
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
        }
      });

    return () => {
      active = false;
    };
  }, [retryCount]);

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
        <Link className="manage-events__create" to="/admin/events/new">
          Create Event
        </Link>
      </header>

      {location.state?.success && (
        <p className="manage-events__success" role="status">
          {location.state.success}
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
              setRetryCount((count) => count + 1);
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
            <EventTable events={filteredEvents} />
          ) : (
            <p className="manage-events__no-results" role="status">
              No events match your filters.
            </p>
          )}
        </>
      )}
    </main>
  );
}
