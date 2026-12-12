// Displays the dashboard title and admin profile with a responsive menu control.
export default function AdminNavbar({ user, isSidebarOpen, onMenuToggle }) {
  return (
    <header className="admin-navbar">
      <button
        aria-controls="admin-sidebar"
        aria-expanded={isSidebarOpen}
        aria-label={isSidebarOpen ? 'Close navigation' : 'Open navigation'}
        className="admin-navbar__menu transition-all hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2 focus-visible:ring-violet-300 focus-visible:ring-offset-2"
        onClick={onMenuToggle}
        type="button"
      >
        <span aria-hidden="true" />
        <span aria-hidden="true" />
        <span aria-hidden="true" />
      </button>

      <div className="admin-navbar__heading">
        <p className="admin-eyebrow">ADMIN WORKSPACE</p>
        <h1>Admin Dashboard</h1>
      </div>

      <div className="admin-navbar__account">
        <div className="admin-navbar__profile tw-admin-surface px-3 py-2">
          <span
            aria-hidden="true"
            className="admin-navbar__avatar ring-4 ring-violet-50"
          >
            {user?.name?.trim()?.charAt(0)?.toUpperCase() || 'A'}
          </span>
          <span className="admin-navbar__profile-copy">
            <strong>{user?.name?.trim() || 'Administrator'}</strong>
            {user?.email && <small>{user.email}</small>}
          </span>
        </div>
      </div>
    </header>
  );
}
