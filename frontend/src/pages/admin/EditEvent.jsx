// Loads an event for editing and saves changes through the shared event form.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import EventForm from '../../components/admin/EventForm.jsx';
import {
  listAdminEvents,
  uploadAdminEventPoster,
  updateAdminEvent,
} from '../../services/eventService.js';
import './ManageEvents.css';

export default function EditEvent() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const [event, setEvent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;

    listAdminEvents()
      .then((events) => {
        const selectedEvent = events.find(
          (item) => String(item.id) === eventId,
        );
        if (active) {
          if (selectedEvent) {
            setEvent(selectedEvent);
          } else {
            setError('Event not found.');
          }
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError instanceof Error && requestError.message
              ? requestError.message
              : 'Unable to load event.',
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
  }, [eventId, retryCount]);

  const handleUpdate = async (formData) => {
    const { posterFile, removePoster, ...eventData } = formData;
    if (posterFile) {
      const result = await uploadAdminEventPoster(posterFile);
      eventData.posterUrl = result.poster.url;
      eventData.posterPublicId = result.poster.publicId;
    } else if (removePoster) {
      eventData.posterUrl = null;
      eventData.posterPublicId = null;
    }
    await updateAdminEvent(eventId, eventData);
    navigate('/admin/events', {
      replace: true,
      state: { success: 'Event updated successfully.' },
    });
  };

  return (
    <main className="manage-events">
      <header className="create-event__heading">
        <Link
          className="create-event__back tw-admin-control"
          to="/admin/events"
        >
          <svg
            aria-hidden="true"
            fill="none"
            viewBox="0 0 24 24"
          >
            <path
              d="M19 12H5m0 0 7 7m-7-7 7-7"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
          </svg>
          <span>Back to Manage Events</span>
        </Link>
        <p className="admin-eyebrow">EVENT WORKSPACE</p>
        <h1>Edit Event</h1>
        <p>Update event details and ticket capacity.</p>
      </header>

      {loading && (
        <p className="manage-events__state" role="status">
          Loading event…
        </p>
      )}

      {!loading && error && (
        <div className="manage-events__error" role="alert">
          <p>{error}</p>
          {error !== 'Event not found.' && (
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
          )}
        </div>
      )}

      {!loading && !error && event && (
        <EventForm
          initialValues={event}
          onSubmit={handleUpdate}
          submitLabel="Save Changes"
        />
      )}
    </main>
  );
}
