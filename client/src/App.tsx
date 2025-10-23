import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from 'react-query';
import { ReactQueryDevtools } from 'react-query/devtools';
import { AuthProvider } from './contexts/AuthContext';
import { TenantProvider } from './contexts/TenantContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

// Pages
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Loans from './pages/Loans';
import Customers from './pages/Customers';
import {
  CreateLoan,
  LoanDetails,
  CreateCustomer,
  CustomerDetails,
  Payments,
  PaymentDetails,
  Documents,
  Reports,
  Settings,
  Users,
  Profile
} from './pages/PlaceholderPages';

// Create a client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 10 * 60 * 1000, // 10 minutes
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthProvider>
          <TenantProvider>
            <div className="min-h-screen bg-primary-100">
              <Routes>
                {/* Public routes */}
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                
                {/* Protected routes */}
                <Route path="/" element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }>
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="dashboard" element={<Dashboard />} />
                  
                  {/* Loan Management */}
                  <Route path="loans" element={<Loans />} />
                  <Route path="loans/new" element={<CreateLoan />} />
                  <Route path="loans/:id" element={<LoanDetails />} />
                  
                  {/* Customer Management */}
                  <Route path="customers" element={<Customers />} />
                  <Route path="customers/new" element={<CreateCustomer />} />
                  <Route path="customers/:id" element={<CustomerDetails />} />
                  
                  {/* Payment Management */}
                  <Route path="payments" element={<Payments />} />
                  <Route path="payments/:id" element={<PaymentDetails />} />
                  
                  {/* Document Management */}
                  <Route path="documents" element={<Documents />} />
                  
                  {/* Reports */}
                  <Route path="reports" element={<Reports />} />
                  
                  {/* Settings & Admin */}
                  <Route path="settings" element={<Settings />} />
                  <Route path="users" element={
                    <ProtectedRoute requiredRoles={['ADMIN', 'MANAGER']}>
                      <Users />
                    </ProtectedRoute>
                  } />
                  
                  {/* Profile */}
                  <Route path="profile" element={<Profile />} />
                </Route>
                
                {/* Catch all route */}
                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </div>
          </TenantProvider>
        </AuthProvider>
      </Router>
      <ReactQueryDevtools initialIsOpen={false} />
    </QueryClientProvider>
  );
}

export default App;