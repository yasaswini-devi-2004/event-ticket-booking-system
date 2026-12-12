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
        <Link
          className="admin-quick-link tw-admin-surface hover:-translate-y-1 hover:border-violet-200 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
          to="/admin/events"
        >
          <span aria-hidden="true" className="admin-quick-link__icon">
            <svg fill="none" viewBox="0 0 24 24">
              <rect
                height="15"
                rx="2.5"
                stroke="currentColor"
                strokeWidth="1.7"
                width="17"
                x="3.5"
                y="5.5"
              />
              <path
                d="M7.5 3.5v4m9-4v4m-13 3h17"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.7"
              />
              <path
                d="M8 14h3m-3 3h8"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.7"
              />
            </svg>
          </span>
          <span aria-hidden="true" className="admin-quick-link__arrow">
            ↗
          </span>
          <span className="admin-quick-link__eyebrow">EVENT WORKSPACE</span>
          <strong>Manage Events</strong>
          <span>Review your listings and availability.</span>
        </Link>
        <Link
          className="admin-quick-link tw-admin-surface hover:-translate-y-1 hover:border-violet-200 hover:shadow-lg focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
          to="/admin/events/new"
        >
          <span aria-hidden="true" className="admin-quick-link__icon">
            <svg fill="none" viewBox="0 0 24 24">
              <path
                d="M12 5v14m-7-7h14"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="2"
              />
            </svg>
          </span>
          <span aria-hidden="true" className="admin-quick-link__arrow">
            ↗
          </span>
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
