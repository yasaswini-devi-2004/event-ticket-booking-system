// Wraps the authentication API endpoints used by the React auth context.
import { apiRequest } from './apiClient.js';

export async function register(credentials) {
  return apiRequest('/api/auth/register', {
    method: 'POST',
    body: credentials,
  });
}

export async function login(credentials) {
  const result = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: credentials,
  });
  return result.user;
}

export async function getCurrentUser() {
  try {
    const result = await apiRequest('/api/auth/me');
    return result.user;
  } catch (error) {
    // A 401 means no session; other failures must remain visible to the caller.
    if (error.status === 401) {
      return null;
    }
    throw error;
  }
}

export async function logout() {
  return apiRequest('/api/auth/logout', { method: 'POST' });
}
