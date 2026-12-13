// Lists upcoming public events and provides navigation to event details.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import EventPoster from '../../components/user/EventPoster.jsx';
import { listPublishedEvents } from '../../services/eventService.js';
import useEventRefresh from '../../hooks/useEventRefresh.js';
import {
  formatEventDateTime,
  formatTicketPrice,
  getAvailableSeats,
  getUpcomingEvents,
} from '../../utils/eventFormatters.js';
import { filterEvents, validateEventFilters } from '../../utils/eventFilters.js';

export default function BrowseEvents() {
  const {
    refreshKey, refresh, refreshPending, startRequest, finishRequest,
  } = useEventRefresh();
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minimumPrice, setMinimumPrice] = useState('');
  const [maximumPrice, setMaximumPrice] = useState('');
  const [request, setRequest] = useState({
    key: 0,
    status: 'loading',
    events: [],
    error: '',
  });
  const currentRequest =
    request.key === refreshKey
      ? request
      : request.status === 'success'
        ? { ...request, refreshing: true }
        : { status: 'loading', events: [], error: '' };
  const { events, status, error } = currentRequest;
  const filters = {
    searchTerm,
    category,
    startDate,
    endDate,
    minimumPrice,
    maximumPrice,
  };
  const filterError = validateEventFilters(filters);
  const filteredEvents = filterError ? [] : filterEvents(events, filters);
  const categories = [...new Set(events.map((event) => event.category).filter(Boolean))]
    .sort((first, second) => first.localeCompare(second));

  useEffect(() => {
    let isCurrent = true;

    Promise.resolve()
      .then(() => {
        if (!isCurrent) return null;
        startRequest();
        return listPublishedEvents({ fresh: true });
      })
      .then((publishedEvents) => {
        if (isCurrent && !refreshPending.current) {
          setRequest({
            key: refreshKey,
            status: 'success',
            events: getUpcomingEvents(publishedEvents),
            error: '',
          });
        }
      })
      .catch((requestError) => {
        if (isCurrent && !refreshPending.current) {
          setRequest({
            key: refreshKey,
            status: 'error',
            events: [],
            error:
              requestError instanceof Error
                ? requestError.message
                : 'Please try again.',
          });
        }
      })
      .finally(() => {
        if (isCurrent) {
          finishRequest();
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [refreshKey, refreshPending, startRequest, finishRequest]);

  function retryLoadingEvents() {
    refresh();
  }

  function resetFilters() {
    setSearchTerm('');
    setCategory('');
    setStartDate('');
    setEndDate('');
    setMinimumPrice('');
    setMaximumPrice('');
  }

  return (
    <section aria-labelledby="user-dashboard-title" className="user-page">
      <header className="user-page__heading">
        <p className="user-page__eyebrow">YOUR EVENT SPACE</p>
        <h1 id="user-dashboard-title">User Dashboard</h1>
        <p>Discover experiences and find your next event.</p>
      </header>

      <section aria-labelledby="browse-events-title" className="user-events">
        <div className="user-events__heading">
          <div>
            <p className="user-page__eyebrow">FIND YOUR NEXT EXPERIENCE</p>
            <h2 id="browse-events-title">Browse Events</h2>
          </div>
          <Link className="user-events__bookings-link" to="/dashboard/bookings">
            My Bookings
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        {status === 'loading' && (
          <p className="user-events__message" role="status">
            Loading events…
          </p>
        )}

        {currentRequest.refreshing && (
          <p className="user-events__message" role="status">Refreshing events…</p>
        )}

        {status === 'error' && (
          <div className="user-events__message user-events__message--error">
            <p role="alert">
              Could not load events. {error || 'Please try again.'}
            </p>
            <button onClick={retryLoadingEvents} type="button">
              Retry
            </button>
          </div>
        )}

        {status === 'success' && events.length > 0 && (
          <div
            aria-label="Search and filter events"
            className="user-event-filters"
            role="group"
          >
            <div className="user-event-filters__search">
              <label htmlFor="event-search">Search events</label>
              <div className="user-event-filters__search-controls">
                <input
                  autoComplete="off"
                  id="event-search"
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search name, venue, or category"
                  type="search"
                  value={searchTerm}
                />
                <button
                  disabled={!searchTerm}
                  onClick={() => setSearchTerm('')}
                  type="button"
                >
                  Clear search
                </button>
              </div>
            </div>

            <div className="user-event-filters__field">
              <label htmlFor="event-category-filter">Category</label>
              <select
                id="event-category-filter"
                onChange={(event) => setCategory(event.target.value)}
                value={category}
              >
                <option value="">All categories</option>
                {categories.map((eventCategory) => (
                  <option key={eventCategory} value={eventCategory}>
                    {eventCategory}
                  </option>
                ))}
              </select>
            </div>

            <div className="user-event-filters__field">
              <label htmlFor="event-start-date">Start date</label>
              <input
                id="event-start-date"
                onChange={(event) => setStartDate(event.target.value)}
                type="date"
                value={startDate}
              />
            </div>

            <div className="user-event-filters__field">
              <label htmlFor="event-end-date">End date</label>
              <input
                id="event-end-date"
                onChange={(event) => setEndDate(event.target.value)}
                type="date"
                value={endDate}
              />
            </div>

            <div className="user-event-filters__field">
              <label htmlFor="event-minimum-price">Minimum price (₹)</label>
              <input
                id="event-minimum-price"
                min="0"
                onChange={(event) => setMinimumPrice(event.target.value)}
                step="0.01"
                type="number"
                value={minimumPrice}
              />
            </div>

            <div className="user-event-filters__field">
              <label htmlFor="event-maximum-price">Maximum price (₹)</label>
              <input
                id="event-maximum-price"
                min="0"
                onChange={(event) => setMaximumPrice(event.target.value)}
                step="0.01"
                type="number"
                value={maximumPrice}
              />
            </div>

            <button
              className="user-event-filters__reset"
              onClick={resetFilters}
              type="button"
            >
              Reset Filters
            </button>
          </div>
        )}

        {status === 'success' && filterError && (
          <p className="user-events__filter-error" role="alert">
            {filterError}
          </p>
        )}

        {status === 'success' && events.length === 0 && (
          <p className="user-events__message" role="status">
            No upcoming events are available right now.
          </p>
        )}

        {status === 'success' && events.length > 0 && !filterError &&
          filteredEvents.length === 0 && (
            <p className="user-events__message" role="status">
              No events match your search and filters. Try changing your criteria
              or reset filters.
            </p>
          )}

        {status === 'success' && filteredEvents.length > 0 && !filterError && (
          <div className="user-events__grid">
            {filteredEvents.map((event) => {
              const eventName = event.title || 'Untitled event';
              const availableSeats = getAvailableSeats(event);

              return (
                <article
                  aria-labelledby={`user-event-title-${event.id}`}
                  className="user-event-card"
                  key={event.id}
                >
                  <EventPoster eventName={eventName} posterUrl={event.poster_url} />
                  <div className="user-event-card__body">
                    <div className="user-event-card__topline">
                      <span className="user-event-card__category">
                        {event.category || 'Uncategorized'}
                      </span>
                      <span className="user-event-card__seats">
                        {availableSeats} seats available
                      </span>
                    </div>
                    <h3
                      className="user-event-card__title"
                      id={`user-event-title-${event.id}`}
                    >
                      {eventName}
                    </h3>
                    <p className="user-event-card__description">
                      {event.description || 'Event details will be announced soon.'}
                    </p>
                    <dl className="user-event-card__details">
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
                    </dl>
                    <div className="user-event-card__footer">
                      <p className="user-event-card__price">
                        {formatTicketPrice(event.ticket_price)}
                        <span> per ticket</span>
                      </p>
                      <Link
                        aria-label={`View details for ${eventName}`}
                        className="user-event-card__link"
                        to={`/dashboard/events/${encodeURIComponent(event.id)}`}
                      >
                        View Details
                        <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
