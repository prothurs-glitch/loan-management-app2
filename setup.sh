#!/bin/bash

# Enterprise Loan Management Platform Setup Script
echo "🏢 Setting up Enterprise Loan Management Platform..."
echo "=================================================="

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 16+ first."
    exit 1
fi

# Check if PostgreSQL is available
if ! command -v psql &> /dev/null; then
    echo "⚠️  PostgreSQL CLI not found. Make sure PostgreSQL is installed and accessible."
fi

# Install root dependencies
echo "📦 Installing root dependencies..."
npm install

# Install server dependencies
echo "📦 Installing server dependencies..."
cd server && npm install

# Install client dependencies
echo "📦 Installing client dependencies..."
cd ../client && npm install

# Go back to root
cd ..

# Create environment file for server
echo "⚙️  Setting up environment configuration..."
if [ ! -f "server/.env" ]; then
    cp server/.env.example server/.env
    echo "✅ Created server/.env from example. Please update with your database credentials."
else
    echo "ℹ️  server/.env already exists."
fi

# Create uploads directory
mkdir -p server/uploads
echo "✅ Created uploads directory"

# Check if database connection is configured
echo ""
echo "🔧 Configuration Required:"
echo "1. Update server/.env with your PostgreSQL connection string"
echo "2. Ensure PostgreSQL is running"
echo "3. Run database migrations: cd server && npx prisma migrate dev"
echo ""
echo "Example DATABASE_URL format:"
echo "postgresql://username:password@localhost:5432/loan_management?schema=public"
echo ""
echo "🚀 Setup complete! To start the application:"
echo "1. Start database and update .env file"
echo "2. Run migrations: cd server && npx prisma migrate dev"
echo "3. Start development: npm run dev"
echo ""
echo "Default URLs:"
echo "- Frontend: http://localhost:3000"
echo "- Backend API: http://localhost:3001"
echo ""
echo "Demo credentials (after creating a user):"
echo "- Email: admin@demo.com"
echo "- Password: password123"
echo ""
echo "Happy coding! 🎉"