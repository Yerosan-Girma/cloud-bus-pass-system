import { useQueryClient } from '@tanstack/react-query';
import { useLiveUpdates } from '../services/useLiveUpdates.js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  getStoredAccessToken,
  setStoredSession
} from '../services/apiClient.js';
import { authService } from '../services/apiServices.js';
import { USER_STORAGE_KEY } from '../constants/index.js';

const AuthContext = createContext(null);

function loadCachedUser() {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => loadCachedUser());
  const [loadingSession, setLoadingSession] = useState(Boolean(getStoredAccessToken()));
  const [justLoggedOut, setJustLoggedOut] = useState(false);

  useEffect(() => {
    if (!justLoggedOut) return undefined;
    const timer = setTimeout(() => setJustLoggedOut(false), 150);
    return () => clearTimeout(timer);
  }, [justLoggedOut]);

  const cache = useQueryClient();
  useLiveUpdates(null, loadingSession ? null : user?.id);
  const refreshProfile = useCallback(async () => {
    const token = getStoredAccessToken();
    if (!token) {
      setUser(null);
      setLoadingSession(false);
      return null;
    }
    try {
      const profile = await authService.getMe();
      setUser(profile);
      setStoredSession(getStoredAccessToken(), profile);
      return profile;
    } catch {
      setStoredSession(null, null);
      setUser(null);
      return null;
    } finally {
      setLoadingSession(false);
    }
  }, []);

  useEffect(() => {
    if (getStoredAccessToken()) {
      refreshProfile();
    } else {
      setLoadingSession(false);
    }
  }, [refreshProfile]);

  const login = useCallback(async (credentials) => {
    setJustLoggedOut(false);
    const data = await authService.login(credentials);
    setStoredSession(data.accessToken, data.user);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(async (payload) => {
    setJustLoggedOut(false);
    const data = await authService.register(payload);
    setStoredSession(data.accessToken, data.user);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    const token = getStoredAccessToken();
    setJustLoggedOut(true);
    cache.clear();
    setStoredSession(null, null);
    setUser(null);
    try {
      await authService.logout(token);
    } catch {
      // Local session is already cleared
    }
  }, [cache]);

  const clearJustLoggedOut = useCallback(() => setJustLoggedOut(false), []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      loadingSession,
      justLoggedOut,
      clearJustLoggedOut,
      setUser,
      login,
      register,
      logout,
      refreshProfile
    }),
    [user, loadingSession, justLoggedOut, clearJustLoggedOut, login, register, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
