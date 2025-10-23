import React, { useState } from 'react';
import { useQuery } from 'react-query';
import { dashboardApi } from '../services/api';
import {
  CurrencyDollarIcon,
  UsersIcon,
  DocumentTextIcon,
  CreditCardIcon,
  TrendingUpIcon,
  TrendingDownIcon,
  ExclamationTriangleIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface DashboardStats {
  totals: {
    loans: number;
    activeLoans: number;
    customers: number;
    outstanding: number;
    revenue: number;
    newLoans: number;
    pendingApprovals: number;
    overduePayments: number;
  };
  metrics: {
    defaultRate: number;
    approvalRate: number;
    averageLoanAmount: number;
  };
  distributions: {
    loans: Array<{
      status: string;
      count: number;
      amount: number;
    }>;
    payments: Array<{
      status: string;
      count: number;
      amount: number;
    }>;
  };
  recentActivity: Array<{
    id: string;
    action: string;
    entity: string;
    user: {
      firstName: string;
      lastName: string;
    };
    createdAt: string;
  }>;
}

const Dashboard: React.FC = () => {
  const [period, setPeriod] = useState('30d');

  // Fetch dashboard overview
  const { data: overview, isLoading: overviewLoading, error: overviewError } = useQuery<DashboardStats>(
    ['dashboard-overview', period],
    () => dashboardApi.getOverview({ period }),
    { refetchInterval: 30000 } // Refresh every 30 seconds
  );

  // Fetch trends data
  const { data: loanTrends } = useQuery(
    ['dashboard-trends', 'loans', period],
    () => dashboardApi.getTrends({ type: 'loans', period }),
    { enabled: !!overview }
  );

  const { data: paymentTrends } = useQuery(
    ['dashboard-trends', 'payments', period],
    () => dashboardApi.getTrends({ type: 'payments', period }),
    { enabled: !!overview }
  );

  const { data: revenueTrends } = useQuery(
    ['dashboard-trends', 'revenue', period],
    () => dashboardApi.getTrends({ type: 'revenue', period }),
    { enabled: !!overview }
  );

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(value);
  };

  const formatPercentage = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  if (overviewLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="loading-spinner"></div>
      </div>
    );
  }

  if (overviewError) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="flex items-center">
          <ExclamationTriangleIcon className="h-5 w-5 text-red-400 mr-2" />
          <span className="text-red-800">Failed to load dashboard data</span>
        </div>
      </div>
    );
  }

  const COLORS = ['#10B981', '#F59E0B', '#EF4444', '#3B82F6', '#8B5CF6', '#EC4899'];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-gray-600">Overview of your loan management system</p>
        </div>
        <div className="flex items-center space-x-2">
          <label htmlFor="period" className="text-sm font-medium text-gray-700">
            Period:
          </label>
          <select
            id="period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
          >
            <option value="7d">Last 7 days</option>
            <option value="30d">Last 30 days</option>
            <option value="90d">Last 90 days</option>
            <option value="1y">Last year</option>
          </select>
        </div>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="card">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <DocumentTextIcon className="h-8 w-8 text-primary-500" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Total Loans</p>
              <p className="text-2xl font-semibold text-gray-900">
                {overview?.totals.loans.toLocaleString()}
              </p>
              <p className="text-sm text-gray-600">
                {overview?.totals.activeLoans} active
              </p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <CurrencyDollarIcon className="h-8 w-8 text-green-500" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Outstanding</p>
              <p className="text-2xl font-semibold text-gray-900">
                {formatCurrency(overview?.totals.outstanding || 0)}
              </p>
              <p className="text-sm text-gray-600">
                {formatCurrency(overview?.totals.revenue || 0)} revenue
              </p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <UsersIcon className="h-8 w-8 text-blue-500" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Customers</p>
              <p className="text-2xl font-semibold text-gray-900">
                {overview?.totals.customers.toLocaleString()}
              </p>
              <p className="text-sm text-gray-600">
                {overview?.totals.newLoans} new loans
              </p>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <ExclamationTriangleIcon className="h-8 w-8 text-orange-500" />
            </div>
            <div className="ml-4">
              <p className="text-sm font-medium text-gray-500">Alerts</p>
              <p className="text-2xl font-semibold text-gray-900">
                {overview?.totals.pendingApprovals + overview?.totals.overduePayments}
              </p>
              <p className="text-sm text-gray-600">
                {overview?.totals.pendingApprovals} approvals, {overview?.totals.overduePayments} overdue
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Performance Metrics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Performance Metrics</h3>
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Default Rate</span>
              <div className="flex items-center">
                <span className="text-lg font-semibold text-gray-900">
                  {formatPercentage(overview?.metrics.defaultRate || 0)}
                </span>
                <TrendingDownIcon className="h-4 w-4 text-red-500 ml-1" />
              </div>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Approval Rate</span>
              <div className="flex items-center">
                <span className="text-lg font-semibold text-gray-900">
                  {formatPercentage(overview?.metrics.approvalRate || 0)}
                </span>
                <TrendingUpIcon className="h-4 w-4 text-green-500 ml-1" />
              </div>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-gray-600">Avg Loan Amount</span>
              <span className="text-lg font-semibold text-gray-900">
                {formatCurrency(overview?.metrics.averageLoanAmount || 0)}
              </span>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Loan Status Distribution</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={overview?.distributions.loans || []}
                  cx="50%"
                  cy="50%"
                  outerRadius={60}
                  fill="#8884d8"
                  dataKey="count"
                  label={({ status, count }) => `${status}: ${count}`}
                >
                  {(overview?.distributions.loans || []).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">Recent Activity</h3>
          <div className="space-y-3">
            {overview?.recentActivity.slice(0, 5).map((activity) => (
              <div key={activity.id} className="flex items-start space-x-3">
                <CheckCircleIcon className="h-5 w-5 text-green-500 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900">
                    <span className="font-medium">
                      {activity.user.firstName} {activity.user.lastName}
                    </span>{' '}
                    {activity.action} {activity.entity}
                  </p>
                  <p className="text-xs text-gray-500">
                    {new Date(activity.createdAt).toLocaleDateString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Loan Applications Trend
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={loanTrends?.data || []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line 
                  type="monotone" 
                  dataKey="value" 
                  stroke="#2563EB" 
                  strokeWidth={2}
                  name="Loan Amount"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 mb-4">
            Revenue Trend
          </h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueTrends?.data || []}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                <Legend />
                <Bar 
                  dataKey="value" 
                  fill="#10B981" 
                  name="Revenue"
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;