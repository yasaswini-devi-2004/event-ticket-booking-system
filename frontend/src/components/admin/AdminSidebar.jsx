// Renders the admin navigation, mobile drawer, and shared logout control.
import { Link, NavLink } from 'react-router-dom';
import LogoutButton from '../LogoutButton.jsx';

const adminLinks = [
  { label: 'Dashboard', to: '/admin', mark: 'D' },
  { label: 'Manage Events', to: '/admin/events', mark: 'E' },
  { label: 'Create Event', to: '/admin/events/new', mark: 'C' },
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
          <span aria-hidden="true" className="admin-sidebar__brand-mark">
            B
          </span>
          <span className="admin-sidebar__brand-copy">
            <strong>BookMyEvent</strong>
            <small>ADMIN CONSOLE</small>
          </span>
        </Link>

        <nav aria-label="Admin navigation" className="admin-sidebar__nav">
          {adminLinks.map(({ label, to, mark }) => (
            <NavLink
              className={({ isActive }) =>
                `admin-sidebar__link${isActive ? ' is-active' : ''}`
              }
              end
              key={to}
              onClick={onClose}
              to={to}
            >
              <span aria-hidden="true" className="admin-sidebar__link-mark">
                {mark}
              </span>
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="admin-sidebar__footer">
          <p>Manage every moment, in one place.</p>
          <LogoutButton className="admin-sidebar__logout" />
        </div>
      </aside>
    </>
  );
}
