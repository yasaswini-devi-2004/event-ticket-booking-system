// Reuses the existing auth logout action and handles its navigation and error state.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';

export default function LogoutButton({ className }) {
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
        Log out
      </button>
      {logoutError && (
        <p className="logout-error" role="alert">
          {logoutError}
        </p>
      )}
    </>
  );
}
