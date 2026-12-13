// Provides the user dashboard heading and mobile navigation toggle.
export default function UserNavbar({
  isSidebarOpen,
  onMenuToggle,
  userName,
}) {
  return (
    <header className="user-navbar">
      <button
        aria-controls="user-sidebar"
        aria-expanded={isSidebarOpen}
        aria-label={`${isSidebarOpen ? 'Close' : 'Open'} navigation`}
        className="user-navbar__menu"
        onClick={onMenuToggle}
        type="button"
      >
        <svg
          aria-hidden="true"
          fill="none"
          viewBox="0 0 24 24"
        >
          {isSidebarOpen ? (
            <path
              d="m6 6 12 12M18 6 6 18"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.8"
            />
          ) : (
            <path
              d="M4 7h16M4 12h16M4 17h16"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.8"
            />
          )}
        </svg>
      </button>
      <div className="user-navbar__heading">
        <span>YOUR EVENT SPACE</span>
        <strong>Welcome back, {userName}</strong>
      </div>
    </header>
  );
}
