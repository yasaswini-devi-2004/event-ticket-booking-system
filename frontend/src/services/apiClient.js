// Sends credentialed API requests with JSON handling and CSRF headers.
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? 'http://localhost:3000' : '');

function getCookie(name) {
  if (typeof document === 'undefined') {
    return null;
  }

  const cookie = document.cookie
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));

  if (!cookie) {
    return null;
  }

  try {
    return decodeURIComponent(cookie.slice(name.length + 1));
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function apiRequest(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  const requestOptions = { ...options, method, headers, credentials: 'include' };

  if (options.body !== undefined) {
    const isFormData =
      typeof FormData !== 'undefined' && options.body instanceof FormData;
    const isBlob = typeof Blob !== 'undefined' && options.body instanceof Blob;
    if (isFormData || isBlob || typeof options.body === 'string') {
      requestOptions.body = options.body;
    } else {
      headers.set('Content-Type', 'application/json');
      requestOptions.body = JSON.stringify(options.body);
    }
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    // Echo the readable CSRF cookie in a header for requests using ambient auth cookies.
    const csrfToken = getCookie('csrf_token');
    if (csrfToken) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, requestOptions);
  if (response.status === 204) {
    return null;
  }

  let result;
  try {
    result = await response.json();
  } catch {
    result = null;
  }

  if (!response.ok) {
    throw new ApiError(
      result?.message || 'The request could not be completed.',
      response.status,
    );
  }

  return result;
}
