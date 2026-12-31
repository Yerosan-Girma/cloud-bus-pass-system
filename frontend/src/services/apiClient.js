import axios from 'axios';
import { ACCESS_TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../constants/index.js';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

export class ApiClientError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', errors = [] } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.errors = errors;
  }
}

export function getStoredAccessToken() {
  try {
    return window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredSession(accessToken, user = null) {
  try {
    if (accessToken) {
      window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, accessToken);
    } else {
      window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    }
    if (user) {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    } else if (user === null) {
      window.localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function getCookieValue(name) {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export const apiClient = axios.create({
  baseURL,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json'
  }
});

apiClient.interceptors.request.use((config) => {
  const token = getStoredAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const csrf = getCookieValue('csrfToken');
  if (csrf && ['post', 'put', 'patch', 'delete'].includes(String(config.method || '').toLowerCase())) {
    config.headers['X-CSRF-Token'] = csrf;
  }
  return config;
});

let refreshPromise = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const code = error?.response?.data?.code;
    const url = originalRequest?.url || '';

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !url.includes('/auth/login') &&
      !url.includes('/auth/refresh') &&
      !url.includes('/auth/register')
    ) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = apiClient.post('/auth/refresh', {}).finally(() => {
            refreshPromise = null;
          });
        }
        const refreshRes = await refreshPromise;
        const newToken = refreshRes?.data?.data?.accessToken;
        const user = refreshRes?.data?.data?.user;
        if (newToken) {
          setStoredSession(newToken, user || undefined);
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(originalRequest);
        }
      } catch {
        setStoredSession(null, null);
      }
    }

    const message =
      error?.response?.data?.message ||
      error?.message ||
      'Network error communicating with backend API';
    return Promise.reject(
      new ApiClientError(message, {
        status: status || 500,
        code: code || 'REQUEST_FAILED',
        errors: error?.response?.data?.errors || []
      })
    );
  }
);
