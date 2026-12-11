// Renders the registration form with password checks and submission feedback.
import { useState } from 'react';

const initialFormData = {
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
};

const validateForm = ({ name, email, password, confirmPassword }) => {
  const errors = {};
  const normalizedName = name.trim();
  const normalizedEmail = email.trim();

  if (!normalizedName) {
    errors.name = 'Name is required.';
  }

  if (!normalizedEmail) {
    errors.email = 'Email is required.';
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password) {
    errors.password = ['Please enter a password.'];
  } else {
    const passwordErrors = [];

    if (password.length < 8) {
      passwordErrors.push('Password must be at least 8 characters.');
    }
    if (!/[A-Z]/.test(password)) {
      passwordErrors.push('Password must include at least one uppercase letter.');
    }
    if (!/[a-z]/.test(password)) {
      passwordErrors.push('Password must include at least one lowercase letter.');
    }
    if (!/\d/.test(password)) {
      passwordErrors.push('Password must include at least one number.');
    }

    if (passwordErrors.length > 0) {
      errors.password = passwordErrors;
    }
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Confirm password is required.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
};

function RegistrationForm({ onRegister }) {
  const [formData, setFormData] = useState(initialFormData);
  const [errors, setErrors] = useState({});
  const [isRegistered, setIsRegistered] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const passwordRequirements = [
    { label: '8 characters or more', valid: formData.password.length >= 8 },
    { label: 'An uppercase letter', valid: /[A-Z]/.test(formData.password) },
    { label: 'A lowercase letter', valid: /[a-z]/.test(formData.password) },
    { label: 'A number', valid: /\d/.test(formData.password) },
  ];

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((currentData) => ({ ...currentData, [name]: value }));
    setIsRegistered(false);
    setServerError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationErrors = validateForm(formData);
    setErrors(validationErrors);
    setServerError('');

    if (Object.keys(validationErrors).length > 0) {
      setIsRegistered(false);
      return;
    }

    setIsSubmitting(true);
    try {
      await onRegister({
        name: formData.name.trim(),
        email: formData.email.trim(),
        password: formData.password,
      });
      setIsRegistered(true);
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : 'Unable to register. Please try again.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      aria-label="Registration"
      className="auth-form"
      noValidate
      onSubmit={handleSubmit}
    >
      <div className="auth-field">
        <label htmlFor="registration-name">Name</label>
        <input
          autoComplete="name"
          id="registration-name"
          name="name"
          required
          type="text"
          value={formData.name}
          onChange={handleChange}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'registration-name-error' : undefined}
        />
        {errors.name && (
          <p id="registration-name-error" role="alert">
            {errors.name}
          </p>
        )}
      </div>

      <div className="auth-field">
        <label htmlFor="registration-email">Email</label>
        <input
          autoComplete="email"
          id="registration-email"
          name="email"
          required
          type="email"
          value={formData.email}
          onChange={handleChange}
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? 'registration-email-error' : undefined}
        />
        {errors.email && (
          <p id="registration-email-error" role="alert">
            {errors.email}
          </p>
        )}
      </div>

      <div className="auth-field">
        <label htmlFor="registration-password">Password</label>
        <div className="auth-input-wrap">
          <input
            autoComplete="new-password"
            id="registration-password"
            minLength={8}
            name="password"
            required
            type={showPassword ? 'text' : 'password'}
            value={formData.password}
            onChange={handleChange}
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? 'registration-password-error' : undefined
            }
          />
          <button
            aria-label={`${showPassword ? 'Hide' : 'Show'} password`}
            className="password-toggle"
            onClick={() => setShowPassword((visible) => !visible)}
            type="button"
          >
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
              {showPassword && <path d="m3 3 18 18" />}
            </svg>
          </button>
        </div>
        <ul aria-label="Password requirements" className="password-requirements">
          {passwordRequirements.map(({ label, valid }) => (
            <li data-valid={String(valid)} key={label}>
              <span aria-hidden="true">{valid ? '✓' : '○'}</span>
              {label}
            </li>
          ))}
        </ul>
        {errors.password && (
          <ul id="registration-password-error" role="alert">
            {errors.password.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="auth-field">
        <label htmlFor="registration-confirm-password">Confirm Password</label>
        <div className="auth-input-wrap">
          <input
            autoComplete="new-password"
            id="registration-confirm-password"
            name="confirmPassword"
            required
            type={showConfirmPassword ? 'text' : 'password'}
            value={formData.confirmPassword}
            onChange={handleChange}
            aria-invalid={Boolean(errors.confirmPassword)}
            aria-describedby={
              errors.confirmPassword
                ? 'registration-confirm-password-error'
                : undefined
            }
          />
          <button
            aria-label={`${showConfirmPassword ? 'Hide' : 'Show'} confirm password`}
            className="password-toggle"
            onClick={() => setShowConfirmPassword((visible) => !visible)}
            type="button"
          >
            <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
              <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z" />
              <circle cx="12" cy="12" r="3" />
              {showConfirmPassword && <path d="m3 3 18 18" />}
            </svg>
          </button>
        </div>
        {errors.confirmPassword && (
          <p id="registration-confirm-password-error" role="alert">
            {errors.confirmPassword}
          </p>
        )}
      </div>

      <button className="auth-submit" disabled={isSubmitting} type="submit">
        {isSubmitting ? 'Registering…' : 'Register'}
      </button>
      {serverError && <p className="auth-message auth-message--error" role="alert">{serverError}</p>}
      {isRegistered && <p className="auth-message auth-message--success" role="status">Registration successful!</p>}
      <p className="auth-switch">
        Already have an account? <a href="/login">Login</a>
      </p>
    </form>
  );
}

export default RegistrationForm;