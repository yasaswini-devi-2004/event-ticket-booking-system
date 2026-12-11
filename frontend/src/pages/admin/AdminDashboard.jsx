// Displays the admin welcome, event-management shortcuts, and overview.
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/useAuth.js';

export default function AdminDashboard() {
  const { user } = useAuth();
  const displayName = user?.name?.trim() || 'Admin';

  return (
    <main aria-labelledby="admin-welcome-title" className="admin-content">
      <section aria-labelledby="admin-welcome-title" className="admin-welcome">
        <p className="admin-eyebrow">YOUR EVENT WORKSPACE</p>
        <h2 id="admin-welcome-title">Welcome back, {displayName}</h2>
        <p className="admin-welcome__description">
          Manage event listings, keep availability up to date, and help every
          guest have a smooth booking experience.
        </p>
      </section>

      <nav aria-label="Dashboard quick links" className="admin-quick-links">
        <Link className="admin-quick-link" to="/admin/events">
          <span className="admin-quick-link__eyebrow">EVENT WORKSPACE</span>
          <strong>Manage Events</strong>
          <span>Review your listings and availability.</span>
        </Link>
        <Link className="admin-quick-link" to="/admin/events/new">
          <span className="admin-quick-link__eyebrow">GET STARTED</span>
          <strong>Create Event</strong>
          <span>Publish a new experience for your guests.</span>
        </Link>
      </nav>

      <section
        aria-labelledby="admin-events-overview-title"
        className="admin-events-overview"
      >
        <div className="admin-events-overview__heading">
          <div>
            <p className="admin-eyebrow">EVENT MANAGEMENT</p>
            <h2 id="admin-events-overview-title">Events overview</h2>
          </div>
          <Link to="/admin/events">Open event manager</Link>
        </div>
        <p>
          Keep event details and availability organized from your event
          management workspace.
        </p>
      </section>
    </main>
  );
}
