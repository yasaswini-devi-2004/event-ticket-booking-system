// Reuses the existing auth logout action and handles its navigation and error state.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';

export default function LogoutButton({ className, showIcon = false }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    setLogoutError('');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setLogoutError('Unable to log out. Please try again.');
    }
  };

  return (
    <>
      <button
        className={className}
        onClick={handleLogout}
        type="button"
      >
        {showIcon && (
          <svg
            aria-hidden="true"
            fill="none"
            height="16"
            viewBox="0 0 24 24"
            width="16"
          >
            <path
              d="M10 5H5.5A1.5 1.5 0 0 0 4 6.5v11A1.5 1.5 0 0 0 5.5 19H10m4-3 4-4-4-4m4 4H9"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            />
          </svg>
        )}
        <span>Log out</span>
      </button>
      {logoutError && (
        <p className="logout-error" role="alert">
          {logoutError}
        </p>
      )}
    </>
  );
}
