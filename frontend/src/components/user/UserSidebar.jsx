// Renders user navigation, profile identity, and the shared logout control.
import { Link, NavLink } from 'react-router-dom';
import LogoutButton from '../LogoutButton.jsx';

const userLinks = [
  { label: 'Browse Events', to: '/dashboard', icon: 'browse' },
  { label: 'My Bookings', to: '/dashboard/bookings', icon: 'bookings' },
];

export default function UserSidebar({ isOpen, onClose, userName }) {
  return (
    <>
      {isOpen && (
        <button
          aria-label="Dismiss user navigation backdrop"
          className="user-sidebar__backdrop"
          onClick={onClose}
          type="button"
        />
      )}
      <aside
        aria-label="User sidebar"
        className={`user-sidebar${isOpen ? ' is-open' : ' is-collapsed'}`}
        id="user-sidebar"
      >
        <Link
          aria-label="BookMyEvent user home"
          className="user-sidebar__brand"
          onClick={onClose}
          to="/dashboard"
        >
          <img
            alt="BookMyEvent logo"
            className="user-sidebar__brand-logo"
            src="/bookmyevent-logo.png"
          />
          <span>USER PORTAL</span>
        </Link>

        <nav aria-label="User navigation" className="user-sidebar__nav">
          <div className="user-sidebar__profile">
            <span aria-hidden="true" className="user-sidebar__avatar">
              {userName.charAt(0).toUpperCase()}
            </span>
            <span className="user-sidebar__profile-copy">
              <small>Signed in as</small>
              <strong>{userName}</strong>
            </span>
          </div>

          <div className="user-sidebar__links">
            {userLinks.map(({ label, to, icon }) => (
              <NavLink
                className={({ isActive }) =>
                  `user-sidebar__link${isActive ? ' is-active' : ''}`
                }
                end
                key={to}
                onClick={onClose}
                to={to}
              >
                <span aria-hidden="true" className="user-sidebar__link-icon">
                  <svg fill="none" viewBox="0 0 24 24">
                    {icon === 'browse' ? (
                      <>
                        <rect
                          height="15"
                          rx="2"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          width="16"
                          x="4"
                          y="5.5"
                        />
                        <path
                          d="M8 3.5v4m8-4v4M4.5 10h15"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeWidth="1.7"
                        />
                      </>
                    ) : (
                      <path
                        d="M4.5 8.5a2 2 0 0 0 0 4v3a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-3a2 2 0 0 0 0-4v-3a1 1 0 0 0-1-1h-13a1 1 0 0 0-1 1v3Zm7.5-2v11"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.7"
                      />
                    )}
                  </svg>
                </span>
                <span className="user-sidebar__link-label">{label}</span>
              </NavLink>
            ))}
          </div>

          <div className="user-sidebar__footer">
            <LogoutButton className="user-sidebar__logout" showIcon />
          </div>
        </nav>
      </aside>
    </>
  );
}
