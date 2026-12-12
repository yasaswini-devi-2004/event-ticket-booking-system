// Renders the admin navigation, mobile drawer, and shared logout control.
import { Link, NavLink } from 'react-router-dom';
import LogoutButton from '../LogoutButton.jsx';

const adminLinks = [
  { label: 'Dashboard', to: '/admin', icon: 'dashboard' },
  { label: 'Manage Events', to: '/admin/events', icon: 'events' },
  { label: 'Create Event', to: '/admin/events/new', icon: 'create' },
];

export default function AdminSidebar({ isOpen, onClose }) {
  return (
    <>
      {isOpen && (
        <button
          aria-label="Dismiss navigation backdrop"
          className="admin-sidebar__backdrop"
          onClick={onClose}
          type="button"
        />
      )}
      <aside
        aria-label="Admin sidebar"
        className={`admin-sidebar${isOpen ? ' is-open' : ' is-collapsed'}`}
        id="admin-sidebar"
      >
        <Link
          aria-label="BookMyEvent admin home"
          className="admin-sidebar__brand"
          onClick={onClose}
          to="/admin"
        >
          <img
            alt="BookMyEvent logo"
            className="admin-sidebar__brand-logo"
            src="/bookmyevent-logo.png"
          />
          <span className="admin-sidebar__brand-copy">
            <small>ADMIN CONSOLE</small>
          </span>
        </Link>

        <nav aria-label="Admin navigation" className="admin-sidebar__nav">
          <p className="admin-sidebar__nav-label">WORKSPACE</p>
          {adminLinks.map(({ label, to, icon }) => (
            <NavLink
              className={({ isActive }) =>
                `admin-sidebar__link flex flex-row items-center justify-start gap-3 h-16 w-full shrink-0 whitespace-nowrap px-3 text-[13px]${isActive ? ' is-active' : ''}`
              }
              end
              key={to}
              onClick={onClose}
              to={to}
            >
              <span aria-hidden="true" className="admin-sidebar__link-mark">
                <svg aria-hidden="true" fill="none" viewBox="0 0 24 24">
                  {icon === 'dashboard' && (
                    <>
                      <rect
                        height="6.5"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        width="6.5"
                        x="4"
                        y="4"
                      />
                      <rect
                        height="6.5"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        width="6.5"
                        x="13.5"
                        y="4"
                      />
                      <rect
                        height="6.5"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        width="6.5"
                        x="4"
                        y="13.5"
                      />
                      <rect
                        height="6.5"
                        rx="1.2"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        width="6.5"
                        x="13.5"
                        y="13.5"
                      />
                    </>
                  )}
                  {icon === 'events' && (
                    <>
                      <rect
                        height="15"
                        rx="2"
                        stroke="currentColor"
                        strokeWidth="1.7"
                        width="15"
                        x="4.5"
                        y="5.5"
                      />
                      <path
                        d="M8 3.5v4m8-4v4m-11.5 2h15M8 13h3m-3 3.5h8"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="1.7"
                      />
                    </>
                  )}
                  {icon === 'create' && (
                    <path
                      d="M12 5v14m-7-7h14"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeWidth="1.9"
                    />
                  )}
                </svg>
              </span>
              <span className="admin-sidebar__link-label">{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar__footer">
          <p>Manage every moment, in one place.</p>
          <LogoutButton
            className="admin-sidebar__logout tw-admin-control min-h-11 w-full justify-start px-3 text-left text-xs hover:-translate-y-0.5 hover:shadow-md"
            showIcon
          />
        </div>
      </aside>
    </>
  );
}
