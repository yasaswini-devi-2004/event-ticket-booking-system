// Tests user navigation, responsive drawer behavior, and shared logout.
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import UserLayout from '../pages/user/UserLayout.jsx';
import { useAuth } from '../context/useAuth.js';

vi.mock('../context/useAuth.js', () => ({
  useAuth: vi.fn(),
}));

const userProfile = {
  id: 2,
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  role: 'USER',
};

const logout = vi.fn();

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="current-location">{location.pathname}</output>;
}

function renderUserLayout(path = '/dashboard') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<UserLayout />} path="/dashboard">
          <Route element={<h1>Browse Events</h1>} index />
          <Route element={<h1>My Bookings</h1>} path="bookings" />
        </Route>
        <Route element={<p>Login screen</p>} path="/login" />
      </Routes>
      <LocationProbe />
    </MemoryRouter>,
  );
}

describe('UserLayout', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuth.mockReturnValue({ user: userProfile, logout });
  });

  it('shows the signed-in user and user navigation destinations', () => {
    renderUserLayout();

    const navigation = screen.getByRole('navigation', {
      name: /user navigation/i,
    });
    expect(within(navigation).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(
      within(navigation).getByRole('link', { name: /browse events/i }),
    ).toHaveAttribute('href', '/dashboard');
    expect(
      within(navigation).getByRole('link', { name: /my bookings/i }),
    ).toHaveAttribute('href', '/dashboard/bookings');
    expect(
      within(navigation).getByRole('button', { name: /log out/i }),
    ).toBeInTheDocument();
    expect(
      within(navigation).getByRole('link', { name: /browse events/i }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('renders without crashing when the restored session has no name', () => {
    useAuth.mockReturnValue({
      user: {
        id: 2,
        email: 'ada@example.com',
        role: 'USER',
      },
      logout,
    });
    renderUserLayout();

    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
  });

  it('navigates to My Bookings and marks it as the active destination', async () => {
    const user = userEvent.setup();
    renderUserLayout();

    await user.click(screen.getByRole('link', { name: /my bookings/i }));

    expect(
      screen.getByRole('heading', { name: /my bookings/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent(
      '/dashboard/bookings',
    );
    expect(
      screen.getByRole('link', { name: /my bookings/i }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('opens and closes the mobile navigation drawer', async () => {
    const user = userEvent.setup();
    const previousWidth = window.innerWidth;
    Object.defineProperty(window, 'innerWidth', {
      configurable: true,
      value: 390,
    });
    const view = renderUserLayout();

    try {
      const sidebar = screen.getByRole('complementary', {
        name: /user sidebar/i,
      });
      const menuButton = screen.getByRole('button', {
        name: /open navigation/i,
      });

      expect(sidebar).toHaveClass('is-collapsed');
      await user.click(menuButton);
      expect(menuButton).toHaveAttribute('aria-expanded', 'true');
      expect(sidebar).toHaveClass('is-open');

      await user.click(
        screen.getByRole('button', {
          name: /dismiss user navigation backdrop/i,
        }),
      );
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');
      expect(sidebar).toHaveClass('is-collapsed');
    } finally {
      view.unmount();
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: previousWidth,
      });
    }
  });

  it('asks before logging out and allows the user to stay signed in', async () => {
    const user = userEvent.setup();
    renderUserLayout();

    await user.click(screen.getByRole('button', { name: /log out/i }));
    const dialog = screen.getByRole('dialog', { name: /log out/i });
    expect(logout).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: /stay signed in/i }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/dashboard');
  });

  it('logs out after confirmation and returns to login', async () => {
    const user = userEvent.setup();
    renderUserLayout();
    await user.click(screen.getByRole('button', { name: /log out/i }));
    expect(logout).not.toHaveBeenCalled();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /yes, log out/i }));

    await waitFor(() => {
      expect(logout).toHaveBeenCalledOnce();
      expect(screen.getByTestId('current-location')).toHaveTextContent('/login');
    });
  });

  it('reports logout failures and allows retrying', async () => {
    const user = userEvent.setup();
    logout.mockRejectedValueOnce(new Error('Network error'));
    renderUserLayout();
    await user.click(screen.getByRole('button', { name: /log out/i }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /yes, log out/i }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/unable to log out/i);
    expect(within(dialog).getByRole('button', { name: /yes, log out/i })).toBeEnabled();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/dashboard');
    await user.click(within(dialog).getByRole('button', { name: /yes, log out/i }));
    await waitFor(() => expect(screen.getByTestId('current-location')).toHaveTextContent('/login'));
    expect(logout).toHaveBeenCalledTimes(2);
  });

  it('prevents duplicate logout requests while one is in progress', async () => {
    const user = userEvent.setup();
    let resolveLogout;
    logout.mockReturnValueOnce(new Promise((resolve) => { resolveLogout = resolve; }));
    renderUserLayout();
    await user.click(screen.getByRole('button', { name: /log out/i }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: /yes, log out/i });
    await user.click(confirm);
    expect(confirm).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: /stay signed in/i })).toBeDisabled();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(logout).toHaveBeenCalledOnce();
    await act(async () => resolveLogout());
    expect(screen.getByTestId('current-location')).toHaveTextContent('/login');
  });
});
