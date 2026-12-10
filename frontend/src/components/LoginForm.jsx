import { useState } from 'react';

const initialCredentials = {
  email: '',
  password: '',
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validateCredentials = ({ email, password }) => {
  const errors = {};
  const normalizedEmail = email.trim();

  if (!normalizedEmail) {
    errors.email = 'Email is required.';
  } else if (!emailPattern.test(normalizedEmail)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!password) {
    errors.password = 'Password is required.';
  }

  return errors;
};

const getLoginErrorMessage = (error) => {
  if (
    error instanceof Error &&
    /invalid (?:email or password|credentials)/i.test(error.message)
  ) {
    return 'Invalid email or password.';
  }

  return 'Unable to log in. Please try again.';
};

function LoginForm({ onLogin }) {
  const [credentials, setCredentials] = useState(initialCredentials);
  const [validationErrors, setValidationErrors] = useState({});
  const [loginError, setLoginError] = useState('');
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setCredentials((currentCredentials) => ({
      ...currentCredentials,
      [name]: value,
    }));
    setValidationErrors((currentErrors) => ({
      ...currentErrors,
      [name]: '',
    }));
    setLoginError('');
    setIsLoggedIn(false);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const errors = validateCredentials(credentials);
    setValidationErrors(errors);
    setLoginError('');
    setIsLoggedIn(false);

    if (Object.keys(errors).length > 0) {
      return;
    }

    setIsSubmitting(true);

    try {
      await onLogin({
        email: credentials.email.trim(),
        password: credentials.password,
      });
      setIsLoggedIn(true);
    } catch (error) {
      setLoginError(getLoginErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form aria-label="Login" noValidate onSubmit={handleSubmit}>
      <div>
        <label htmlFor="login-email">Email</label>
        <input
          autoComplete="email"
          id="login-email"
          name="email"
          required
          type="email"
          value={credentials.email}
          onChange={handleChange}
          aria-invalid={Boolean(validationErrors.email)}
          aria-describedby={
            validationErrors.email ? 'login-email-error' : undefined
          }
        />
        {validationErrors.email && (
          <p id="login-email-error" role="alert">
            {validationErrors.email}
          </p>
        )}
      </div>

      <div>
        <label htmlFor="login-password">Password</label>
        <input
          autoComplete="current-password"
          id="login-password"
          name="password"
          required
          type="password"
          value={credentials.password}
          onChange={handleChange}
          aria-invalid={Boolean(validationErrors.password)}
          aria-describedby={
            validationErrors.password ? 'login-password-error' : undefined
          }
        />
        {validationErrors.password && (
          <p id="login-password-error" role="alert">
            {validationErrors.password}
          </p>
        )}
      </div>

      <button disabled={isSubmitting} type="submit">
        Login
      </button>
      <a href="/register">Register</a>

      {loginError && <p role="alert">{loginError}</p>}
      {isLoggedIn && <p role="status">Login successful!</p>}
    </form>
  );
}

export default LoginForm;