export class ApiError extends Error {
  constructor(status, code, message, details = undefined) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(path, options = {}, { retryOnAuth = true } = {}) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };

  const response = await fetch(`/api${path}`, {
    ...options,
    headers,
    credentials: 'include',
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  // Automatically attempt one silent token refresh on 401 (except auth endpoints)
  if (
    response.status === 401 &&
    retryOnAuth &&
    !path.startsWith('/auth/')
  ) {
    const refreshRes = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });
    if (refreshRes.ok) {
      return request(path, options, { retryOnAuth: false });
    }
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = data?.error || {};
    throw new ApiError(
      response.status,
      err.code || 'REQUEST_FAILED',
      err.message || 'Something went wrong. Please try again.',
      err.details
    );
  }

  return data;
}

export const api = {
  health: () => request('/health', { method: 'GET' }, { retryOnAuth: false }),
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
  logout: () => request('/auth/logout', { method: 'POST' }, { retryOnAuth: false }),
  me: () => request('/me', { method: 'GET' }),
  updateProfile: (payload) => request('/me', { method: 'PATCH', body: payload }),
  changePassword: (payload) => request('/me/password', { method: 'POST', body: payload }),
};
