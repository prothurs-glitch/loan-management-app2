# Enterprise Loan Management Platform

A comprehensive full-stack loan management web application designed for businesses with enterprise features including multi-tenant architecture, role-based access control, advanced reporting, and robust financial management capabilities.

## Features

### 🏢 Enterprise Features
- **Multi-tenant architecture** - Complete data isolation between organizations
- **Role-based access control** - Admin, Manager, Officer, Auditor, and Customer roles
- **Advanced security** - JWT authentication, rate limiting, audit trails
- **Professional UI** - Modern, responsive design with enterprise-grade UX

### 💼 Core Functionality
- **Loan Management** - Complete loan lifecycle from application to closure
- **Customer Management** - Comprehensive customer profiles and relationship tracking
- **Payment Processing** - Automated payment scheduling and tracking
- **Document Management** - Secure document upload, review, and approval workflows
- **Reporting & Analytics** - Real-time dashboards and comprehensive business reports
- **Workflow Management** - Configurable approval processes and status tracking

### 📊 Business Intelligence
- **Real-time Dashboard** - Key performance indicators and metrics
- **Risk Analysis** - Credit scoring and risk assessment tools
- **Financial Reporting** - Portfolio analytics and performance metrics
- **Regulatory Compliance** - Audit trails and compliance reporting

## Technology Stack

### Backend
- **Node.js** with TypeScript
- **Express.js** - Web application framework
- **Prisma ORM** - Database toolkit
- **PostgreSQL** - Primary database
- **JWT** - Authentication and authorization
- **Multer** - File upload handling
- **Winston** - Logging and monitoring
- **PDF-lib** - PDF generation
- **XLSX** - Excel report generation

### Frontend
- **React 18** with TypeScript
- **React Router v6** - Client-side routing
- **React Query** - Data fetching and caching
- **Tailwind CSS** - Utility-first CSS framework
- **Headless UI** - Accessible UI components
- **Heroicons** - Professional icon set
- **Recharts** - Data visualization and charts
- **React Hook Form** - Form handling and validation

### Infrastructure
- **Docker** ready (configuration not included in this demo)
- **Environment-based configuration**
- **Comprehensive error handling**
- **Request logging and monitoring**
- **File upload with validation**

## Installation

### Prerequisites
- Node.js 16+ and npm
- PostgreSQL 12+
- Git

### Quick Start

1. **Clone the repository**
```bash
git clone <repository-url>
cd loan-management-app
```

2. **Install dependencies**
```bash
npm run install:all
```

3. **Set up environment variables**
```bash
cd server
cp .env.example .env
# Edit .env with your database credentials and configuration
```

4. **Set up the database**
```bash
cd server
npx prisma migrate dev --name init
npx prisma generate
```

5. **Start the development servers**
```bash
# From the root directory
npm run dev
```

This will start:
- Backend API on http://localhost:3001
- Frontend application on http://localhost:3000

## Configuration

### Environment Variables

#### Server Configuration (`server/.env`)
```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/loan_management?schema=public"

# JWT Configuration
JWT_SECRET="your-super-secure-jwt-secret-key"

# Server Configuration
PORT=3001
NODE_ENV="development"
CLIENT_URL="http://localhost:3000"

# File Upload
UPLOAD_DIR="./uploads"
MAX_FILE_SIZE=52428800

# Email Configuration (optional)
EMAIL_HOST=""
EMAIL_PORT=587
EMAIL_USER=""
EMAIL_PASS=""
```

#### Client Configuration (`client/.env`)
```env
REACT_APP_API_URL=http://localhost:3001/api
```

### Database Setup

The application uses PostgreSQL with Prisma ORM. The database schema includes:

- **Tenants** - Multi-tenant data isolation
- **Users** - Authentication and user management
- **Customers** - Customer information and profiles
- **Loans** - Loan applications and management
- **Payments** - Payment tracking and processing
- **Documents** - File management and workflows
- **Audit Logs** - Complete activity tracking

## API Documentation

### Authentication Endpoints
```
POST /api/auth/login      - User login
POST /api/auth/register   - User registration
POST /api/auth/refresh    - Token refresh
```

### Core Resources
```
GET    /api/loans         - List loans
POST   /api/loans         - Create loan
GET    /api/loans/:id     - Get loan details
PATCH  /api/loans/:id     - Update loan

GET    /api/customers     - List customers
POST   /api/customers     - Create customer
GET    /api/customers/:id - Get customer details
PATCH  /api/customers/:id - Update customer

GET    /api/payments      - List payments
POST   /api/payments      - Record payment
PATCH  /api/payments/:id  - Update payment
```

### Analytics & Reports
```
GET /api/dashboard/overview  - Dashboard metrics
GET /api/dashboard/trends    - Trend analysis
GET /api/reports/portfolio   - Portfolio report
GET /api/reports/payments    - Payment report
```

## User Roles & Permissions

### Admin
- Full system access
- User management
- System configuration
- All data access

### Manager
- Loan approval authority
- Team oversight
- Full reporting access
- User role assignment

### Officer
- Process applications
- Customer interaction
- Limited reporting
- Assigned loan management

### Auditor
- Read-only access
- Full reporting
- Audit trail review
- Compliance reporting

## Application Structure

```
loan-management-app/
├── server/                 # Backend API
│   ├── src/
│   │   ├── routes/        # API endpoints
│   │   ├── middleware/    # Auth, logging, error handling
│   │   ├── services/      # Business logic
│   │   └── index.ts       # Server entry point
│   ├── prisma/
│   │   └── schema.prisma  # Database schema
│   └── package.json
├── client/                # Frontend React app
│   ├── src/
│   │   ├── components/    # Reusable components
│   │   ├── pages/         # Page components
│   │   ├── contexts/      # React contexts
│   │   ├── services/      # API client
│   │   └── App.tsx        # Main app component
│   └── package.json
└── README.md
```

## Development

### Database Migrations
```bash
cd server
npx prisma migrate dev --name migration_name
npx prisma generate
```

### Building for Production
```bash
# Build frontend
cd client
npm run build

# Start production server
cd ../server
npm run build
npm start
```

### Testing
```bash
# Backend tests
cd server
npm test

# Frontend tests
cd client
npm test
```

## Security Features

- **JWT Authentication** with secure token handling
- **Role-based access control** at API and UI levels
- **Request rate limiting** to prevent abuse
- **Input validation** and sanitization
- **SQL injection protection** through Prisma ORM
- **XSS protection** with secure headers
- **Audit logging** for all critical operations
- **File upload validation** with type restrictions

## Performance Optimizations

- **Database indexing** on frequently queried fields
- **Query optimization** with Prisma
- **Caching** with React Query
- **Lazy loading** for large datasets
- **Pagination** for list views
- **Image optimization** and compression
- **Bundle splitting** for frontend

## Monitoring & Logging

- **Winston logging** with structured logs
- **Request/response logging** with timing
- **Error tracking** and reporting
- **Performance monitoring** built-in
- **Database query logging** for optimization

## Deployment

### Docker Deployment (Recommended)
```bash
# Build and run with Docker Compose
docker-compose up -d
```

### Manual Deployment
1. Set up PostgreSQL database
2. Configure environment variables
3. Run database migrations
4. Build and start the application
5. Set up reverse proxy (nginx recommended)
6. Configure SSL certificates
7. Set up monitoring and backups

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:
- Create an issue in the repository
- Check the documentation
- Review the API endpoints

## Roadmap

### Phase 1 (Current)
- [x] Core loan management functionality
- [x] User authentication and authorization
- [x] Basic reporting and analytics
- [x] Multi-tenant architecture

### Phase 2 (Planned)
- [ ] Advanced workflow management
- [ ] Integration APIs for third-party services
- [ ] Mobile-responsive improvements
- [ ] Advanced risk modeling
- [ ] Automated compliance reporting

### Phase 3 (Future)
- [ ] Machine learning for risk assessment
- [ ] Real-time notifications
- [ ] Advanced document OCR
- [ ] API rate limiting and quotas
- [ ] Multi-language support

---

**Enterprise Loan Management Platform** - Built with modern technologies for scalable financial services.