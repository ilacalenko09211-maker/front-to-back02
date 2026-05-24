import apiClient from './client';

export const getUsers = () =>
  apiClient.get('/api/users');

export const getUser = (id) =>
  apiClient.get(`/api/users/${id}`);

export const updateUser = (id, data) =>
  apiClient.put(`/api/users/${id}`, data);

export const blockUser = (id) =>
  apiClient.delete(`/api/users/${id}`);
