import axios from 'axios';

const apiClient = axios.create({
  baseURL: import.meta.env.DEV ? '' : 'http://localhost:3000',
  headers: { 'Content-Type': 'application/json' },
});

// Подстановка access-токена в каждый запрос
apiClient.interceptors.request.use(
  (config) => {
    const accessToken = localStorage.getItem('accessToken');
    if (accessToken) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// При 401 — попытка обновить токен через refresh и повторить запрос
apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status !== 401 || originalRequest._retry) {
      return Promise.reject(error);
    }
    const accessToken = localStorage.getItem('accessToken');
    const refreshToken = localStorage.getItem('refreshToken');
    if (!accessToken || !refreshToken) {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      return Promise.reject(error);
    }
    originalRequest._retry = true;
    try {
      const { data } = await axios.post(
        (import.meta.env.DEV ? '' : 'http://localhost:3000') + '/api/auth/refresh',
        { refreshToken },
        { headers: { 'Content-Type': 'application/json' } }
      );
      localStorage.setItem('accessToken', data.accessToken);
      localStorage.setItem('refreshToken', data.refreshToken);
      originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
      return apiClient(originalRequest);
    } catch (refreshError) {
      localStorage.removeItem('accessToken');
      localStorage.removeItem('refreshToken');
      return Promise.reject(refreshError);
    }
  }
);

export default apiClient;
