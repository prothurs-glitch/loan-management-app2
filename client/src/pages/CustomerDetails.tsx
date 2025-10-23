import React from 'react';

const CustomerDetails: React.FC = () => {
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customer Details</h1>
          <p className="text-gray-600">View and manage customer information</p>
        </div>
      </div>

      <div className="card">
        <div className="text-center py-12">
          <h3 className="text-lg font-medium text-gray-900 mb-2">Customer Details</h3>
          <p className="text-gray-600">
            Detailed customer view with loans, payments, and documents will be implemented here.
          </p>
        </div>
      </div>
    </div>
  );
};

export default CustomerDetails;