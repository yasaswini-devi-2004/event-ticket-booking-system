// Restores the session and exposes login, registration, and logout actions.
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AuthContext from './AuthContext.js';
import * as authService from '../services/authService.js';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    let active = true;

    // Ignore session restoration results if the provider unmounts before the request completes.
    authService
      .getCurrentUser()
      .then((currentUser) => {
        if (active) {
          setUser(currentUser);
        }
      })
      .catch(() => {
        if (active) {
          setSessionError('Unable to verify your session. Please try again.');
        }
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (credentials) => {
    const authenticatedUser = await authService.login(credentials);
    setUser(authenticatedUser);
    setSessionError('');
    return authenticatedUser;
  }, []);

  const signUp = useCallback(
    (credentials) => authService.register(credentials),
    [],
  );

  const signOut = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isLoading,
      sessionError,
      login: signIn,
      register: signUp,
      logout: signOut,
    }),
    [user, isLoading, sessionError, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
