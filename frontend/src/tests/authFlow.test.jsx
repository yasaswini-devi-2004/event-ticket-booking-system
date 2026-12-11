// Tests auth API integration, cookie/CSRF requests, redirects, and role-based UI.
import { render, screen } from '@testing-library/react';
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

  it('renders the user dashboard without admin navigation for USER', async () => {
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
    renderAt('/dashboard');

    expect(
      await screen.findByRole('heading', { name: /user dashboard/i }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: /admin/i }),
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
    expect(
      screen.getByRole('link', { name: /manage events/i }),
    ).toHaveAttribute('href', '/admin');
  });
});
