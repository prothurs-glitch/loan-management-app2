import React from 'react';

const Customers: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
          <p className="text-gray-600">Manage customer relationships and information</p>
        </div>
        <button className="btn-primary">
          New Customer
        </button>
      </div>

      <div className="card">
        <div className="text-center py-12">
          <h3 className="text-lg font-medium text-gray-900 mb-2">Customer Management</h3>
          <p className="text-gray-600 mb-4">
            Customer management features will be implemented here.
          </p>
          <div className="text-sm text-gray-500">
            Features include: customer profiles, credit scoring, risk assessment, and communication tracking.
          </div>
        </div>
      </div>
    </div>
  );
};

export default Customers;