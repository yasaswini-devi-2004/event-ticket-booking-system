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
    <form aria-label="Registration" noValidate onSubmit={handleSubmit}>
      <div>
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

      <div>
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

      <div>
        <label htmlFor="registration-password">Password</label>
        <input
          autoComplete="new-password"
          id="registration-password"
          minLength={8}
          name="password"
          required
          type="password"
          value={formData.password}
          onChange={handleChange}
          aria-invalid={Boolean(errors.password)}
          aria-describedby={
            errors.password ? 'registration-password-error' : undefined
          }
        />
        {errors.password && (
          <ul id="registration-password-error" role="alert">
            {errors.password.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <label htmlFor="registration-confirm-password">Confirm Password</label>
        <input
          autoComplete="new-password"
          id="registration-confirm-password"
          name="confirmPassword"
          required
          type="password"
          value={formData.confirmPassword}
          onChange={handleChange}
          aria-invalid={Boolean(errors.confirmPassword)}
          aria-describedby={
            errors.confirmPassword
              ? 'registration-confirm-password-error'
              : undefined
          }
        />
        {errors.confirmPassword && (
          <p id="registration-confirm-password-error" role="alert">
            {errors.confirmPassword}
          </p>
        )}
      </div>

      <button disabled={isSubmitting} type="submit">
        {isSubmitting ? 'Registering…' : 'Register'}
      </button>
      {serverError && <p role="alert">{serverError}</p>}
      {isRegistered && <p role="status">Registration successful!</p>}
      <a href="/login">Login</a>
    </form>
  );
}

export default RegistrationForm;