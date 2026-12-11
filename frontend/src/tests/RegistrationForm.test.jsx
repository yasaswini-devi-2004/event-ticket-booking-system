// Verifies registration validation, password checks, and submission states.
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import RegistrationForm from '../components/RegistrationForm.jsx';

const validRegistration = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  password: 'StrongPass1',
  confirmPassword: 'StrongPass1',
};

const enterRegistrationDetails = async (user, overrides = {}) => {
  const details = { ...validRegistration, ...overrides };

  await user.type(screen.getByLabelText('Name'), details.name);
  await user.type(screen.getByLabelText('Email'), details.email);
  await user.type(screen.getByLabelText('Password'), details.password);
  await user.type(
    screen.getByLabelText('Confirm Password'),
    details.confirmPassword,
  );
};

describe('RegistrationForm', () => {
  it('renders all registration fields and the Register button', () => {
    render(<RegistrationForm onRegister={vi.fn()} />);

    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirm Password')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /register/i }),
    ).toBeInTheDocument();
  });

  it('calls the registration callback when valid details are submitted', async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn();
    render(<RegistrationForm onRegister={onRegister} />);

    await enterRegistrationDetails(user);
    await user.click(screen.getByRole('button', { name: /register/i }));

    expect(onRegister).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText(/registration successful/i),
    ).toBeInTheDocument();
  });

  it('shows password requirements and updates them as the password changes', async () => {
    const user = userEvent.setup();
    render(<RegistrationForm onRegister={vi.fn()} />);

    const requirements = screen.getByRole('list', {
      name: /password requirements/i,
    });
    expect(
      within(requirements).getByText(/8 characters or more/i),
    ).toHaveAttribute('data-valid', 'false');

    await user.type(screen.getByLabelText('Password'), 'StrongPass1');

    expect(
      within(requirements).getByText(/8 characters or more/i),
    ).toHaveAttribute('data-valid', 'true');
    expect(
      within(requirements).getByText(/an uppercase letter/i),
    ).toHaveAttribute('data-valid', 'true');
    expect(
      within(requirements).getByText(/a lowercase letter/i),
    ).toHaveAttribute('data-valid', 'true');
    expect(
      within(requirements).getByText(/^a number$/i),
    ).toHaveAttribute('data-valid', 'true');
  });

  it('toggles visibility for password and confirmation fields', async () => {
    const user = userEvent.setup();
    render(<RegistrationForm onRegister={vi.fn()} />);

    const password = screen.getByLabelText('Password');
    const confirmation = screen.getByLabelText('Confirm Password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    await user.click(
      screen.getByRole('button', { name: /show confirm password/i }),
    );

    expect(password).toHaveAttribute('type', 'text');
    expect(confirmation).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: /hide password/i }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('shows a loading state and server error during registration', async () => {
    const user = userEvent.setup();
    let rejectRegistration;
    const onRegister = vi.fn(
      () =>
        new Promise((_, reject) => {
          rejectRegistration = reject;
        }),
    );
    render(<RegistrationForm onRegister={onRegister} />);

    await enterRegistrationDetails(user);
    await user.click(screen.getByRole('button', { name: /register/i }));

    const submitButton = screen.getByRole('button', { name: /registering/i });
    expect(submitButton).toBeDisabled();

    rejectRegistration(new Error('Email already registered'));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /email already registered/i,
    );
    await waitFor(() => expect(submitButton).toBeEnabled());
  });

  it('shows required-field errors when submitted empty', async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn();
    render(<RegistrationForm onRegister={onRegister} />);

    await user.click(screen.getByRole('button', { name: /register/i }));

    expect(screen.getByText(/name is required/i)).toBeInTheDocument();
    expect(screen.getByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(
      screen.getByText(/confirm password is required/i),
    ).toBeInTheDocument();
    expect(onRegister).not.toHaveBeenCalled();
  });

  it('shows errors for an invalid email and a weak password', async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn();
    render(<RegistrationForm onRegister={onRegister} />);

    await enterRegistrationDetails(user, {
      email: 'not-an-email',
      password: 'weak',
      confirmPassword: 'weak',
    });
    await user.click(screen.getByRole('button', { name: /register/i }));

    expect(screen.getByText(/valid email address/i)).toBeInTheDocument();
    expect(
      screen.getByText(/at least 8 characters/i),
    ).toBeInTheDocument();
    expect(onRegister).not.toHaveBeenCalled();
  });

  it('rejects passwords that do not meet the character requirements', async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn();
    render(<RegistrationForm onRegister={onRegister} />);

    await enterRegistrationDetails(user, {
      password: 'lowercase1',
      confirmPassword: 'lowercase1',
    });
    await user.click(screen.getByRole('button', { name: /register/i }));

    expect(
      within(screen.getByRole('alert')).getByText(/uppercase letter/i),
    ).toBeInTheDocument();
    expect(onRegister).not.toHaveBeenCalled();
  });

  it('rejects mismatched passwords', async () => {
    const user = userEvent.setup();
    const onRegister = vi.fn();
    render(<RegistrationForm onRegister={onRegister} />);

    await enterRegistrationDetails(user, {
      confirmPassword: 'DifferentPass2',
    });
    await user.click(screen.getByRole('button', { name: /register/i }));

    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(onRegister).not.toHaveBeenCalled();
  });
});