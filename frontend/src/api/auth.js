import apiClient from './client';

export const register = (data) =>
  apiClient.post('/api/auth/register', data);

export const login = (data) =>
  apiClient.post('/api/auth/login', data);

export const me = () =>
  apiClient.get('/api/auth/me');

export const refresh = (refreshToken) =>
  apiClient.post('/api/auth/refresh', { refreshToken });
