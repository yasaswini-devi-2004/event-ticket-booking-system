// Verifies login form rendering, validation, feedback, and password visibility.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import LoginForm from '../components/LoginForm.jsx';

const validCredentials = {
  email: 'ada@example.com',
  password: 'Lovelace123',
};

const renderLoginForm = (onLogin = vi.fn()) => {
  render(<LoginForm onLogin={onLogin} />);
  return onLogin;
};

const enterCredentials = async (user, credentials = validCredentials) => {
  await user.type(screen.getByLabelText('Email'), credentials.email);
  await user.type(screen.getByLabelText('Password'), credentials.password);
};

describe('LoginForm', () => {
  it('renders a login form with an accessible name', () => {
    renderLoginForm();

    expect(screen.getByRole('form', { name: /login/i })).toBeInTheDocument();
  });

  it('displays the Email input', () => {
    renderLoginForm();

    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('displays the Password input', () => {
    renderLoginForm();

    expect(screen.getByLabelText('Password')).toBeInTheDocument();
  });

  it('displays the Login button', () => {
    renderLoginForm();

    expect(
      screen.getByRole('button', { name: /^login$/i }),
    ).toBeInTheDocument();
  });

  it('includes a link to the registration page', () => {
    renderLoginForm();

    expect(
      screen.getByRole('link', { name: /register/i }),
    ).toHaveAttribute('href', '/register');
  });

  it('rejects empty email and password values', async () => {
    const user = userEvent.setup();
    const onLogin = renderLoginForm();

    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(screen.getAllByRole('alert')).toHaveLength(2);
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('rejects an invalid email format', async () => {
    const user = userEvent.setup();
    const onLogin = renderLoginForm();

    await enterCredentials(user, {
      email: 'not-an-email',
      password: validCredentials.password,
    });
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(screen.getByText(/valid email/i)).toBeInTheDocument();
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('rejects an empty password when email is provided', async () => {
    const user = userEvent.setup();
    const onLogin = renderLoginForm();

    await user.type(screen.getByLabelText('Email'), validCredentials.email);
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(onLogin).not.toHaveBeenCalled();
  });

  it('calls onLogin with valid credentials', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockResolvedValue(undefined);
    renderLoginForm(onLogin);

    await enterCredentials(user);
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => {
      expect(onLogin).toHaveBeenCalledOnce();
      expect(onLogin).toHaveBeenCalledWith(validCredentials);
    });
  });

  it('displays an error when the credentials are invalid', async () => {
    const user = userEvent.setup();
    const onLogin = vi
      .fn()
      .mockRejectedValue(new Error('Invalid email or password.'));
    renderLoginForm(onLogin);

    await enterCredentials(user);
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent(/invalid email or password/i);
    expect(onLogin).toHaveBeenCalledWith(validCredentials);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('displays a success message after login succeeds', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn().mockResolvedValue(undefined);
    renderLoginForm(onLogin);

    await enterCredentials(user);
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      /login successful/i,
    );
  });

  it('uses a password input type for the Password field', () => {
    renderLoginForm();

    expect(screen.getByLabelText('Password')).toHaveAttribute(
      'type',
      'password',
    );
  });

  it('shows and hides the password', async () => {
    const user = userEvent.setup();
    renderLoginForm();
    const password = screen.getByLabelText('Password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(password).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('disables submission while the login request is pending', async () => {
    const user = userEvent.setup();
    let resolveLogin;
    const onLogin = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveLogin = resolve;
        }),
    );
    renderLoginForm(onLogin);

    await enterCredentials(user);
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    const submitButton = screen.getByRole('button', { name: /logging in/i });
    expect(submitButton).toBeDisabled();

    resolveLogin();
    expect(await screen.findByRole('status')).toHaveTextContent(
      /login successful/i,
    );
    await waitFor(() => expect(submitButton).toBeEnabled());
  });
});