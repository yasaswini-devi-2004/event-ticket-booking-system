// Tests auth API integration, cookie/CSRF requests, redirects, and role-based UI.
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App.jsx';
import { AuthProvider } from '../context/AuthProvider.jsx';

function jsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: () => 'application/json',
    },
    json: async () => body,
  };
}

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

async function fillRegistration(user) {
  await user.type(screen.getByLabelText('Name'), 'Ada Lovelace');
  await user.type(screen.getByLabelText('Email'), 'ada@example.com');
  await user.type(screen.getByLabelText('Password'), 'StrongPass1');
  await user.type(
    screen.getByLabelText('Confirm Password'),
    'StrongPass1',
  );
}

describe('frontend authentication flow', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
    document.cookie = 'csrf_token=csrf-value.signature; Path=/';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.cookie = 'csrf_token=; Max-Age=0; Path=/';
  });

  it('registers through the API and redirects to login with success feedback', async () => {
    const user = userEvent.setup();
    fetch
      .mockResolvedValueOnce(jsonResponse({ message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(
        jsonResponse({ message: 'Registration successful' }, 201),
      );
    renderAt('/register');

    await fillRegistration(user);
    await user.click(screen.getByRole('button', { name: /register/i }));

    expect(await screen.findByRole('form', { name: /login/i })).toBeVisible();
    expect(
      screen.getByText(/registration successful/i),
    ).toBeInTheDocument();
    expect(fetch).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/api\/auth\/register$/),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({
          name: 'Ada Lovelace',
          email: 'ada@example.com',
          password: 'StrongPass1',
        }),
      }),
    );
  });

  it('shows registration validation errors returned by the API', async () => {
    const user = userEvent.setup();
    fetch
      .mockResolvedValueOnce(jsonResponse({ message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(
        jsonResponse({ message: 'Email already registered' }, 409),
      );
    renderAt('/register');

    await fillRegistration(user);
    await user.click(screen.getByRole('button', { name: /register/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /email already registered/i,
    );
  });

  it('logs in, sends cookies and CSRF headers, and routes ADMIN to admin dashboard', async () => {
    const user = userEvent.setup();
    fetch
      .mockResolvedValueOnce(jsonResponse({ message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(
        jsonResponse({
          message: 'Login successful',
          user: {
            id: 1,
            name: 'Ada Lovelace',
            email: 'ada@example.com',
            role: 'ADMIN',
          },
        }),
      );
    renderAt('/login');

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'StrongPass1');
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(
      await screen.findByRole('heading', { name: /admin dashboard/i }),
    ).toBeInTheDocument();
    const [, loginOptions] = fetch.mock.calls[1];
    expect(loginOptions.credentials).toBe('include');
    expect(loginOptions.headers.get('X-CSRF-Token')).toBe(
      'csrf-value.signature',
    );
    expect(window.localStorage.getItem('token')).toBeNull();
  });

  it('shows a generic invalid-credentials message on failed login', async () => {
    const user = userEvent.setup();
    fetch
      .mockResolvedValueOnce(jsonResponse({ message: 'Unauthorized' }, 401))
      .mockResolvedValueOnce(
        jsonResponse({ message: 'Invalid email or password' }, 401),
      );
    renderAt('/login');

    await user.type(screen.getByLabelText('Email'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /invalid email or password/i,
    );
  });

  it('redirects an unauthenticated visitor from a protected route to login', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({ message: 'Unauthorized' }, 401),
    );
    renderAt('/admin');

    expect(await screen.findByRole('form', { name: /login/i })).toBeVisible();
  });

  it('redirects an unauthenticated visitor from an admin subroute to login', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({ message: 'Unauthorized' }, 401),
    );
    renderAt('/admin/events');

    expect(await screen.findByRole('form', { name: /login/i })).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: /admin dashboard/i }),
    ).not.toBeInTheDocument();
  });

  it('renders the user dashboard without admin navigation for USER', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({
        user: {
          id: 2,
          name: 'Ada Lovelace',
          email: 'user@example.com',
          role: 'USER',
        },
      }),
    );
    renderAt('/dashboard');

    expect(
      await screen.findByRole('heading', { name: /user dashboard/i }),
    ).toBeInTheDocument();
    const userNavigation = screen.getByRole('navigation', {
      name: /user navigation/i,
    });
    expect(
      within(userNavigation).getByText('Ada Lovelace'),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /admin/i }),
    ).not.toBeInTheDocument();
  });

  it('renders the protected My Bookings route for USER', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({
        user: {
          id: 2,
          name: 'Ada Lovelace',
          email: 'user@example.com',
          role: 'USER',
        },
      }),
    );
    renderAt('/dashboard/bookings');

    expect(
      await screen.findByRole('heading', { name: /my bookings/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('navigation', { name: /user navigation/i }),
    ).toBeInTheDocument();
  });

  it('redirects an unauthenticated visitor from a user route to login', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({ message: 'Unauthorized' }, 401),
    );
    renderAt('/dashboard/bookings');

    expect(await screen.findByRole('form', { name: /login/i })).toBeVisible();
  });

  it('redirects ADMIN away from user-only dashboard routes', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({
        user: {
          id: 1,
          name: 'Admin',
          email: 'admin@example.com',
          role: 'ADMIN',
        },
      }),
    );
    renderAt('/dashboard/bookings');

    expect(
      await screen.findByRole('heading', { name: /admin dashboard/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('navigation', { name: /user navigation/i }),
    ).not.toBeInTheDocument();
  });

  it('redirects USER away from admin routes and hides admin navigation', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({
        user: {
          id: 2,
          name: 'User',
          email: 'user@example.com',
          role: 'USER',
        },
      }),
    );
    renderAt('/admin');

    expect(
      await screen.findByRole('heading', { name: /user dashboard/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /admin/i }),
    ).not.toBeInTheDocument();
  });

  it('keeps an authenticated USER out of admin subroutes', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({
        user: {
          id: 2,
          name: 'User',
          email: 'user@example.com',
          role: 'USER',
        },
      }),
    );
    renderAt('/admin/bookings');

    expect(
      await screen.findByRole('heading', { name: /user dashboard/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: /admin dashboard/i }),
    ).not.toBeInTheDocument();
  });

  it('allows an authenticated ADMIN restored from the session to access /admin', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({
        user: {
          id: 1,
          name: 'Admin',
          email: 'admin@example.com',
          role: 'ADMIN',
        },
      }),
    );
    renderAt('/admin');

    expect(
      await screen.findByRole('heading', { name: /admin dashboard/i }),
    ).toBeInTheDocument();
  });

  it('renders the Manage Events page on its protected admin route', async () => {
    fetch
      .mockResolvedValueOnce(
        jsonResponse({
          user: {
            id: 1,
            name: 'Admin',
            email: 'admin@example.com',
            role: 'ADMIN',
          },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ events: [] }));
    renderAt('/admin/events');

    expect(
      await screen.findByRole('heading', { name: /manage events/i }),
    ).toBeInTheDocument();
    const adminNavigation = screen.getByRole('navigation', {
      name: /admin navigation/i,
    });
    expect(
      within(adminNavigation).getByRole('link', { name: /manage events/i }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('shows a loading state instead of redirecting while the session is checked', async () => {
    let resolveSession;
    fetch.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );
    renderAt('/admin');

    expect(screen.getByRole('status')).toHaveTextContent(/checking your session/i);
    expect(
      screen.queryByRole('form', { name: /login/i }),
    ).not.toBeInTheDocument();

    resolveSession(
      jsonResponse({
        user: {
          id: 1,
          name: 'Admin',
          email: 'admin@example.com',
          role: 'ADMIN',
        },
      }),
    );
    expect(
      await screen.findByRole('heading', { name: /admin dashboard/i }),
    ).toBeInTheDocument();
  });

  it('shows admin navigation only when the authenticated role is ADMIN', async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse({
        user: {
          id: 1,
          name: 'Admin',
          email: 'admin@example.com',
          role: 'ADMIN',
        },
      }),
    );
    renderAt('/dashboard');

    expect(
      await screen.findByRole('heading', { name: /admin dashboard/i }),
    ).toBeInTheDocument();
    const adminNavigation = screen.getByRole('navigation', {
      name: /admin navigation/i,
    });
    expect(
      within(adminNavigation).getByRole('link', { name: /manage events/i }),
    ).toHaveAttribute('href', '/admin/events');
  });
});
