import React, { useState } from 'react';
import { useQuery } from 'react-query';
import { Link } from 'react-router-dom';
import { loansApi, customersApi } from '../services/api';
import { 
  PlusIcon,
  MagnifyingGlassIcon,
  FunnelIcon,
  EyeIcon,
  PencilIcon,
} from '@heroicons/react/24/outline';

interface Loan {
  id: string;
  loanNumber: string;
  amount: number;
  interestRate: number;
  term: number;
  status: string;
  purpose: string;
  applicationDate: string;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
  };
  assignedOfficer?: {
    firstName: string;
    lastName: string;
  };
}

const Loans: React.FC = () => {
  const [filters, setFilters] = useState({
    search: '',
    status: '',
    customerId: '',
    page: 1,
    limit: 20,
  });

  // Fetch loans
  const { data: loansData, isLoading, error } = useQuery(
    ['loans', filters],
    () => loansApi.getAll(filters),
    { keepPreviousData: true }
  );

  // Fetch customers for filter dropdown
  const { data: customersData } = useQuery(
    'customers',
    () => customersApi.getAll({ limit: 100 })
  );

  const handleFilterChange = (key: string, value: string | number) => {
    setFilters(prev => ({ ...prev, [key]: value, page: 1 }));
  };

  const getStatusBadgeClass = (status: string) => {
    const statusMap: Record<string, string> = {
      DRAFT: 'status-draft',
      SUBMITTED: 'status-pending',
      UNDER_REVIEW: 'status-under-review',
      APPROVED: 'status-approved',
      DECLINED: 'status-declined',
      DISBURSED: 'status-disbursed',
      CLOSED: 'status-closed',
      DEFAULTED: 'status-defaulted',
    };
    return statusMap[status] || 'status-draft';
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString();
  };

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <div className="text-red-800">Failed to load loans. Please try again.</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Loans</h1>
          <p className="text-gray-600">Manage all loan applications and approvals</p>
        </div>
        <Link
          to="/loans/new"
          className="btn-primary flex items-center"
        >
          <PlusIcon className="h-5 w-5 mr-2" />
          New Loan
        </Link>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label htmlFor="search" className="block text-sm font-medium text-gray-700 mb-1">
              Search
            </label>
            <div className="relative">
              <MagnifyingGlassIcon className="h-5 w-5 absolute left-3 top-3 text-gray-400" />
              <input
                id="search"
                type="text"
                placeholder="Loan number, customer name..."
                className="pl-10 input-field"
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
              Status
            </label>
            <select
              id="status"
              className="input-field"
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">Draft</option>
              <option value="SUBMITTED">Submitted</option>
              <option value="UNDER_REVIEW">Under Review</option>
              <option value="APPROVED">Approved</option>
              <option value="DECLINED">Declined</option>
              <option value="DISBURSED">Disbursed</option>
              <option value="CLOSED">Closed</option>
              <option value="DEFAULTED">Defaulted</option>
            </select>
          </div>

          <div>
            <label htmlFor="customer" className="block text-sm font-medium text-gray-700 mb-1">
              Customer
            </label>
            <select
              id="customer"
              className="input-field"
              value={filters.customerId}
              onChange={(e) => handleFilterChange('customerId', e.target.value)}
            >
              <option value="">All Customers</option>
              {customersData?.customers?.map((customer: any) => (
                <option key={customer.id} value={customer.id}>
                  {customer.firstName} {customer.lastName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={() => setFilters({ search: '', status: '', customerId: '', page: 1, limit: 20 })}
              className="btn-secondary w-full"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Loans Table */}
      <div className="card p-0 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-64">
            <div className="loading-spinner"></div>
          </div>
        ) : (
          <>
            <div className="table-container">
              <table className="table">
                <thead className="table-header">
                  <tr>
                    <th className="table-header-cell">Loan Number</th>
                    <th className="table-header-cell">Customer</th>
                    <th className="table-header-cell">Amount</th>
                    <th className="table-header-cell">Interest Rate</th>
                    <th className="table-header-cell">Term</th>
                    <th className="table-header-cell">Status</th>
                    <th className="table-header-cell">Application Date</th>
                    <th className="table-header-cell">Actions</th>
                  </tr>
                </thead>
                <tbody className="table-body">
                  {loansData?.loans?.map((loan: Loan) => (
                    <tr key={loan.id} className="hover:bg-gray-50">
                      <td className="table-cell font-medium">{loan.loanNumber}</td>
                      <td className="table-cell">
                        <div>
                          <div className="font-medium text-gray-900">
                            {loan.customer.firstName} {loan.customer.lastName}
                          </div>
                          <div className="text-gray-500 text-sm">{loan.customer.email}</div>
                        </div>
                      </td>
                      <td className="table-cell text-currency">
                        {formatCurrency(loan.amount)}
                      </td>
                      <td className="table-cell">
                        {loan.interestRate.toFixed(2)}%
                      </td>
                      <td className="table-cell">
                        {loan.term} months
                      </td>
                      <td className="table-cell">
                        <span className={`status-badge ${getStatusBadgeClass(loan.status)}`}>
                          {loan.status.replace('_', ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase())}
                        </span>
                      </td>
                      <td className="table-cell">
                        {formatDate(loan.applicationDate)}
                      </td>
                      <td className="table-cell">
                        <div className="flex items-center space-x-2">
                          <Link
                            to={`/loans/${loan.id}`}
                            className="text-primary-600 hover:text-primary-900"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </Link>
                          <button className="text-gray-600 hover:text-gray-900">
                            <PencilIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {loansData?.pagination && (
              <div className="bg-white px-4 py-3 flex items-center justify-between border-t border-gray-200">
                <div className="flex-1 flex justify-between items-center">
                  <div>
                    <p className="text-sm text-gray-700">
                      Showing{' '}
                      <span className="font-medium">
                        {(loansData.pagination.page - 1) * loansData.pagination.limit + 1}
                      </span>{' '}
                      to{' '}
                      <span className="font-medium">
                        {Math.min(
                          loansData.pagination.page * loansData.pagination.limit,
                          loansData.pagination.total
                        )}
                      </span>{' '}
                      of{' '}
                      <span className="font-medium">{loansData.pagination.total}</span>{' '}
                      results
                    </p>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => handleFilterChange('page', Math.max(1, filters.page - 1))}
                      disabled={filters.page === 1}
                      className="relative inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Previous
                    </button>
                    <button
                      onClick={() => handleFilterChange('page', filters.page + 1)}
                      disabled={filters.page >= (loansData.pagination.pages || 1)}
                      className="relative inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Loans;