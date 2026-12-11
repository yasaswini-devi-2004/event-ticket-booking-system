// Exposes auth context to components and guards against use outside its provider.
import { useContext } from 'react';
import AuthContext from './AuthContext.js';

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
