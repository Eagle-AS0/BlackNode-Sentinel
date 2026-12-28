import React, { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';

export const AuthContext = createContext();

const BASE_URL = process.env.REACT_APP_API_URL || '/api';

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null); // access token in MEMORY only (never localStorage)
  const [loading, setLoading] = useState(true);
  const tokenRef = useRef(null);
  const refreshPromiseRef = useRef(null);

  const apiClient = useMemo(() => {
    const client = axios.create({ baseURL: BASE_URL, withCredentials: true, headers: { 'Content-Type': 'application/json' } });
    client.interceptors.request.use((config) => {
      if (tokenRef.current) config.headers.Authorization = `Bearer ${tokenRef.current}`;
      return config;
    });
    client.interceptors.response.use((r) => r, async (error) => {
      const original = error.config;
      const url = original?.url || '';
      const isAuthEndpoint = url.includes('/auth/login') || url.includes('/auth/register') || url.includes('/auth/refresh');
      if (error.response?.status === 401 && original && !original._retry && !isAuthEndpoint) {
        original._retry = true;
        try {
          const newToken = await refreshSession();
          if (newToken) { original.headers.Authorization = `Bearer ${newToken}`; return client(original); }
        } catch { /* fall through */ }
        setToken(null); tokenRef.current = null; setUser(null);
      }
      return Promise.reject(error);
    });
    return client;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applySession = useCallback((data) => {
    const access = data.accessToken || data.token;
    tokenRef.current = access;
    setToken(access);
    if (data.user) setUser(data.user);
    return access;
  }, []);

  const refreshSession = useCallback(async () => {
    if (!refreshPromiseRef.current) {
      refreshPromiseRef.current = axios.post(`${BASE_URL}/auth/refresh`, {}, { withCredentials: true })
        .then((r) => applySession(r.data.data))
        .finally(() => { refreshPromiseRef.current = null; });
    }
    return refreshPromiseRef.current;
  }, [applySession]);

  useEffect(() => {
    refreshSession()
      .then(async () => {
        try { const r = await apiClient.get('/auth/profile'); setUser(r.data.data); } catch { /* profile optional at boot */ }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(async (email, password) => {
    try {
      const r = await apiClient.post('/auth/login', { email, password });
      applySession(r.data.data);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.response?.data?.message || 'Unable to reach the server. Please try again.' };
    }
  }, [apiClient, applySession]);

  const register = useCallback(async (userData) => {
    try {
      const r = await apiClient.post('/auth/register', userData);
      applySession(r.data.data);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.response?.data?.message || 'Unable to reach the server. Please try again.' };
    }
  }, [apiClient, applySession]);

  const logout = useCallback(async () => {
    try { await apiClient.post('/auth/logout', {}); } catch { /* cookie cleared below */ }
    tokenRef.current = null; setToken(null); setUser(null);
  }, [apiClient]);

  const value = { user, token, loading, login, register, logout, apiClient, refreshSession, isAuthenticated: !!token };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
