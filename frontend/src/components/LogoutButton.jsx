// Reuses the existing auth logout action and handles its navigation and error state.
import { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';
import UserDialog from './user/UserDialog.jsx';

export default function LogoutButton({ className, showIcon = false }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const titleId = useId();
  const inProgress = useRef(false);
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  const handleLogout = async () => {
    if (inProgress.current) return;
    inProgress.current = true;
    setPending(true);
    setLogoutError('');
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch {
      setLogoutError('Unable to log out. Please try again.');
    } finally {
      inProgress.current = false;
      setPending(false);
    }
  };

  const closeDialog = () => {
    if (inProgress.current) return;
    setConfirming(false);
    setLogoutError('');
  };

  return (
    <>
      <button
        className={className}
        onClick={() => setConfirming(true)}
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
      {confirming && (
        <UserDialog onClose={closeDialog} pending={pending} titleId={titleId}>
          <h2 id={titleId}>Log out?</h2>
          <p className="user-booking-dialog__hint">Are you sure you want to log out?</p>
          {logoutError && <p className="user-booking-dialog__error" role="alert">{logoutError}</p>}
          {pending && <p role="status">Logging out...</p>}
          <div className="user-booking-dialog__actions">
            <button disabled={pending} onClick={closeDialog} type="button">Stay signed in</button>
            <button className="user-booking-dialog__primary" disabled={pending} onClick={handleLogout} type="button">
              Yes, log out
            </button>
          </div>
        </UserDialog>
      )}
    </>
  );
}
