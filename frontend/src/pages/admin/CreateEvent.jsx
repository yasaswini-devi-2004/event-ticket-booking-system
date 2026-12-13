// Submits event creation through the service layer and returns to Manage Events.
import { Link, useNavigate } from 'react-router-dom';
import EventForm from '../../components/admin/EventForm.jsx';
import {
  createAdminEvent,
  uploadAdminEventPoster,
} from '../../services/eventService.js';
import './ManageEvents.css';

export default function CreateEvent() {
  const navigate = useNavigate();

  const handleCreate = async (formData) => {
    const { posterFile, removePoster, ...eventData } = formData;
    eventData.isPublished = true;
    if (posterFile) {
      const result = await uploadAdminEventPoster(posterFile);
      eventData.posterUrl = result.poster.url;
      eventData.posterPublicId = result.poster.publicId;
    }
    if (removePoster) {
      eventData.posterUrl = null;
      eventData.posterPublicId = null;
    }
    await createAdminEvent(eventData);
    navigate('/admin/events', {
      replace: true,
      state: { success: 'Event created successfully.' },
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
        <h1>Create Event</h1>
        <p>Add the event details and ticket capacity for your guests.</p>
      </header>
      <EventForm onSubmit={handleCreate} />
    </main>
  );
}
