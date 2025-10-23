import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:3001/api',
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Add tenant ID header
    const user = JSON.parse(localStorage.getItem('user') || '{}');
    if (user?.tenant?.id) {
      config.headers['X-Tenant-ID'] = user.tenant.id;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle auth errors
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      // Token expired or invalid
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }).then(res => res.data),

  register: (data: {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    role: string;
    tenantDomain: string;
  }) =>
    api.post('/auth/register', data).then(res => res.data),

  refreshToken: (token: string) =>
    api.post('/auth/refresh', {}, {
      headers: { Authorization: `Bearer ${token}` }
    }).then(res => res.data),
};

// Users API
export const usersApi = {
  getAll: (params?: any) =>
    api.get('/users', { params }).then(res => res.data),

  getById: (id: string) =>
    api.get(`/users/${id}`).then(res => res.data),

  create: (data: any) =>
    api.post('/users', data).then(res => res.data),

  update: (id: string, data: any) =>
    api.patch(`/users/${id}`, data).then(res => res.data),

  delete: (id: string) =>
    api.delete(`/users/${id}`).then(res => res.data),

  changePassword: (id: string, data: { currentPassword: string; newPassword: string }) =>
    api.patch(`/users/${id}/password`, data).then(res => res.data),

  getStats: (id: string) =>
    api.get(`/users/${id}/stats`).then(res => res.data),
};

// Customers API
export const customersApi = {
  getAll: (params?: any) =>
    api.get('/customers', { params }).then(res => res.data),

  getById: (id: string) =>
    api.get(`/customers/${id}`).then(res => res.data),

  create: (data: any) =>
    api.post('/customers', data).then(res => res.data),

  update: (id: string, data: any) =>
    api.patch(`/customers/${id}`, data).then(res => res.data),

  delete: (id: string) =>
    api.delete(`/customers/${id}`).then(res => res.data),

  getStats: (id: string) =>
    api.get(`/customers/${id}/stats`).then(res => res.data),
};

// Loans API
export const loansApi = {
  getAll: (params?: any) =>
    api.get('/loans', { params }).then(res => res.data),

  getById: (id: string) =>
    api.get(`/loans/${id}`).then(res => res.data),

  create: (data: any) =>
    api.post('/loans', data).then(res => res.data),

  update: (id: string, data: any) =>
    api.patch(`/loans/${id}`, data).then(res => res.data),

  updateStatus: (id: string, data: { status: string; comments?: string }) =>
    api.patch(`/loans/${id}/status`, data).then(res => res.data),

  assign: (id: string, data: { officerId: string }) =>
    api.patch(`/loans/${id}/assign`, data).then(res => res.data),
};

// Payments API
export const paymentsApi = {
  getAll: (params?: any) =>
    api.get('/payments', { params }).then(res => res.data),

  getById: (id: string) =>
    api.get(`/payments/${id}`).then(res => res.data),

  create: (data: any) =>
    api.post('/payments', data).then(res => res.data),

  update: (id: string, data: any) =>
    api.patch(`/payments/${id}`, data).then(res => res.data),

  updateStatus: (id: string, data: { status: string; comments?: string }) =>
    api.patch(`/payments/${id}/status`, data).then(res => res.data),

  createSchedule: (loanId: string) =>
    api.post(`/payments/schedule/${loanId}`).then(res => res.data),

  getAnalytics: (params?: any) =>
    api.get('/payments/analytics/summary', { params }).then(res => res.data),
};

// Documents API
export const documentsApi = {
  getAll: (params?: any) =>
    api.get('/documents', { params }).then(res => res.data),

  getById: (id: string) =>
    api.get(`/documents/${id}`).then(res => res.data),

  upload: (formData: FormData) =>
    api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }).then(res => res.data),

  download: (id: string) =>
    api.get(`/documents/${id}/download`, { responseType: 'blob' }),

  updateStatus: (id: string, data: { status: string }) =>
    api.patch(`/documents/${id}/status`, data).then(res => res.data),

  addComment: (id: string, data: { comment: string }) =>
    api.post(`/documents/${id}/comments`, data).then(res => res.data),

  delete: (id: string) =>
    api.delete(`/documents/${id}`).then(res => res.data),

  getAnalytics: () =>
    api.get('/documents/analytics/summary').then(res => res.data),
};

// Dashboard API
export const dashboardApi = {
  getOverview: (params?: any) =>
    api.get('/dashboard/overview', { params }).then(res => res.data),

  getTrends: (params?: any) =>
    api.get('/dashboard/trends', { params }).then(res => res.data),

  getRisk: () =>
    api.get('/dashboard/risk').then(res => res.data),

  getPerformance: () =>
    api.get('/dashboard/performance').then(res => res.data),
};

// Reports API
export const reportsApi = {
  getPortfolio: (params?: any) =>
    api.get('/reports/portfolio', { params }).then(res => res.data),

  getPayments: (params?: any) =>
    api.get('/reports/payments', { params }).then(res => res.data),

  getCustomers: (params?: any) =>
    api.get('/reports/customers', { params }).then(res => res.data),

  getRiskAnalysis: (params?: any) =>
    api.get('/reports/risk-analysis', { params }).then(res => res.data),
};

export default api;