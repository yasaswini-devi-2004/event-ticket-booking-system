// Tests the admin dashboard navigation, mobile menu, profile, and overview content.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdminDashboard from '../pages/admin/AdminDashboard.jsx';
import AdminLayout from '../pages/admin/AdminLayout.jsx';
import { useAuth } from '../context/useAuth.js';

vi.mock('../context/useAuth.js', () => ({
  useAuth: vi.fn(),
}));

const adminUser = {
  id: 1,
  name: 'Morgan Admin',
  email: 'morgan@example.com',
  role: 'ADMIN',
};

const logout = vi.fn();

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="current-location">{location.pathname}</output>;
}

function renderDashboard(path = '/admin') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AdminLayout />} path="/admin">
          <Route element={<AdminDashboard />} index />
          <Route element={<AdminDashboard />} path="events" />
          <Route element={<AdminDashboard />} path="events/new" />
          <Route element={<AdminDashboard />} path="*" />
        </Route>
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('AdminDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ user: adminUser, logout });
  });

  it('renders the requested sidebar destinations and shared logout control', () => {
    renderDashboard();

    const sidebar = screen.getByRole('complementary', {
      name: /admin sidebar/i,
    });
    const navigation = within(sidebar).getByRole('navigation', {
      name: /admin navigation/i,
    });

    expect(within(navigation).getByText('WORKSPACE')).toBeInTheDocument();
    const dashboardLink = within(navigation).getByRole('link', {
      name: /^dashboard$/i,
    });
    expect(dashboardLink).toHaveAttribute('href', '/admin');
    for (const link of within(navigation).getAllByRole('link')) {
      expect(link).toHaveClass(
        'flex',
        'flex-row',
        'items-center',
        'h-16',
        'w-full',
        'gap-3',
        'whitespace-nowrap',
      );
      expect(
        link.querySelector('.admin-sidebar__link-mark'),
      ).toBeInTheDocument();
      expect(
        link.querySelector('.admin-sidebar__link-label'),
      ).toBeInTheDocument();
    }
    expect(
      dashboardLink.querySelector('.admin-sidebar__link-mark svg'),
    ).toBeInTheDocument();
    expect(
      navigation.querySelector('.admin-sidebar__link-indicator'),
    ).not.toBeInTheDocument();
    expect(
      within(navigation).getByRole('link', { name: /manage events/i }),
    ).toHaveAttribute('href', '/admin/events');
    expect(
      within(navigation).getByRole('link', { name: /create event/i }),
    ).toHaveAttribute('href', '/admin/events/new');
    const logoutButton = within(sidebar).getByRole('button', {
      name: /log out/i,
    });
    expect(logoutButton).toHaveClass('tw-admin-control');
    expect(logoutButton.querySelector('svg')).toBeInTheDocument();
  });

  it('shows the admin profile in the navbar', () => {
    renderDashboard();

    expect(
      screen.getByRole('heading', { name: /admin dashboard/i }),
    ).toBeInTheDocument();
    expect(screen.getByText('Morgan Admin')).toBeInTheDocument();
    expect(screen.getByText('morgan@example.com')).toBeInTheDocument();
    expect(
      screen.getByText('Morgan Admin').closest('.admin-navbar__profile'),
    ).toHaveClass('tw-admin-surface');
  });

  it('shows the website logo at the top of the admin sidebar', () => {
    renderDashboard();

    const sidebar = screen.getByRole('complementary', {
      name: /admin sidebar/i,
    });
    expect(
      within(sidebar).getByRole('img', { name: /bookmyevent logo/i }),
    ).toHaveAttribute('src', '/bookmyevent-logo.png');
  });

  it('highlights the current admin destination', () => {
    renderDashboard('/admin/events/new');

    const navigation = screen.getByRole('navigation', {
      name: /admin navigation/i,
    });
    expect(
      within(navigation).getByRole('link', { name: /create event/i }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(navigation).getByRole('link', { name: /create event/i }),
    ).toHaveClass('is-active');
    expect(
      within(navigation).getByRole('link', { name: /manage events/i }),
    ).not.toHaveAttribute('aria-current', 'page');
  });

  it('marks Dashboard active only on the exact admin route', () => {
    renderDashboard('/admin/events');

    const navigation = screen.getByRole('navigation', {
      name: /admin navigation/i,
    });
    expect(
      within(navigation).getByRole('link', { name: /^dashboard$/i }),
    ).not.toHaveAttribute('aria-current', 'page');
    expect(
      within(navigation).getByRole('link', { name: /manage events/i }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('asks the admin for confirmation before logging out', async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole('button', { name: /log out/i }));
    const dialog = screen.getByRole('dialog', { name: /log out/i });
    expect(logout).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: /stay signed in/i }));
    expect(logout).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: /log out/i }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /yes, log out/i }));

    await waitFor(() => {
      expect(logout).toHaveBeenCalledOnce();
      expect(screen.getByTestId('current-location')).toHaveTextContent('/login');
    });
  });

  it('renders the welcome, admin responsibilities, quick links, and event overview', () => {
    renderDashboard();

    expect(
      screen.getByRole('heading', { name: /welcome back, morgan admin/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/manage event listings, keep availability up to date/i),
    ).toBeInTheDocument();

    const quickLinks = screen.getByRole('navigation', {
      name: /dashboard quick links/i,
    });
    expect(
      within(quickLinks).getByRole('link', { name: /manage events/i }),
    ).toHaveAttribute('href', '/admin/events');
    expect(
      within(quickLinks).getByRole('link', { name: /manage events/i }),
    ).toHaveClass('tw-admin-surface');
    expect(
      within(quickLinks).getByRole('link', { name: /create event/i }),
    ).toHaveAttribute('href', '/admin/events/new');
    expect(
      screen.getByRole('heading', { name: /events overview/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: /dashboard statistics/i }),
    ).not.toBeInTheDocument();
  });

  it('opens and closes the collapsible mobile sidebar', async () => {
    const user = userEvent.setup();
    const previousWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 390,
    });
    const view = renderDashboard();

    try {
      const sidebar = screen.getByRole('complementary', {
        name: /admin sidebar/i,
      });
      const menuButton = screen.getByRole('button', {
        name: /open navigation/i,
      });

      await user.click(menuButton);
      expect(menuButton).toHaveAttribute('aria-expanded', 'true');
      expect(sidebar).toHaveClass('is-open');

      await user.click(
        screen.getByRole('button', { name: /^close navigation$/i }),
      );
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).not.toHaveClass('is-open');
    } finally {
      view.unmount();
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: previousWidth,
      });
    }
  });
});
