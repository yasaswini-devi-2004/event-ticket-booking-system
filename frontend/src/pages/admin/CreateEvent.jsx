// Submits event creation through the service layer and returns to Manage Events.
import { Link, useNavigate } from 'react-router-dom';
import EventForm from '../../components/admin/EventForm.jsx';
import { createAdminEvent } from '../../services/eventService.js';
import './ManageEvents.css';

export default function CreateEvent() {
  const navigate = useNavigate();

  const handleCreate = async (eventData) => {
    await createAdminEvent(eventData);
    navigate('/admin/events', {
      replace: true,
      state: { success: 'Event created successfully.' },
    });
  };

  return (
    <main className="manage-events">
      <header className="create-event__heading">
        <Link className="create-event__back" to="/admin/events">
          Back to Manage Events
        </Link>
        <p className="admin-eyebrow">EVENT WORKSPACE</p>
        <h1>Create Event</h1>
        <p>Add the event details and ticket capacity for your guests.</p>
      </header>
      <EventForm onSubmit={handleCreate} />
    </main>
  );
}
