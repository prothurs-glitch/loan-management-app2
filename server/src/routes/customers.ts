import express from 'express';
import { body, query, validationResult } from 'express-validator';
import { PrismaClient } from '@prisma/client';
import { requireRole } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

// Get all customers with filtering and pagination
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('search').optional().isString(),
  query('status').optional().isIn(['ACTIVE', 'INACTIVE', 'SUSPENDED']),
  query('riskLevel').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;
    const status = req.query.status as string;
    const riskLevel = req.query.riskLevel as string;

    const skip = (page - 1) * limit;

    const where: any = {
      tenantId: req.user?.tenantId
    };

    if (search) {
      where.OR = [
        { firstName: { contains: search, mode: 'insensitive' } },
        { lastName: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (status) {
      where.status = status;
    }

    if (riskLevel) {
      where.riskLevel = riskLevel;
    }

    const [customers, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        skip,
        take: limit,
        include: {
          loans: {
            select: {
              id: true,
              status: true,
              amount: true,
              remainingBalance: true,
            }
          },
          _count: {
            select: {
              loans: true,
              documents: true,
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.customer.count({ where })
    ]);

    res.json({
      customers,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

// Get single customer
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        loans: {
          include: {
            payments: {
              orderBy: { dueDate: 'asc' },
              take: 5
            }
          }
        },
        documents: {
          include: {
            uploadedBy: {
              select: {
                firstName: true,
                lastName: true,
              }
            }
          }
        },
        creditChecks: {
          orderBy: { checkedAt: 'desc' }
        }
      }
    });

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    // Ensure customer belongs to user's tenant
    if (customer.tenantId !== req.user?.tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(customer);

  } catch (error) {
    console.error('Get customer error:', error);
    res.status(500).json({ error: 'Failed to fetch customer' });
  }
});

// Create new customer
router.post('/', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('firstName').trim().notEmpty(),
  body('lastName').trim().notEmpty(),
  body('email').isEmail().normalizeEmail(),
  body('phone').trim().notEmpty(),
  body('address').trim().notEmpty(),
  body('city').trim().notEmpty(),
  body('state').trim().notEmpty(),
  body('zipCode').trim().notEmpty(),
  body('country').optional().trim(),
  body('dateOfBirth').optional().isISO8601(),
  body('ssn').optional().trim(),
  body('creditScore').optional().isInt({ min: 300, max: 850 }),
  body('riskLevel').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      firstName,
      lastName,
      email,
      phone,
      address,
      city,
      state,
      zipCode,
      country = 'US',
      dateOfBirth,
      ssn,
      creditScore,
      riskLevel = 'LOW'
    } = req.body;

    // Check if email already exists
    const existingCustomer = await prisma.customer.findUnique({
      where: { email }
    });

    if (existingCustomer) {
      return res.status(400).json({ error: 'Customer with this email already exists' });
    }

    const customer = await prisma.customer.create({
      data: {
        firstName,
        lastName,
        email,
        phone,
        address,
        city,
        state,
        zipCode,
        country,
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
        ssn,
        creditScore,
        riskLevel,
        tenantId: req.user?.tenantId!
      }
    });

    res.status(201).json(customer);

  } catch (error) {
    console.error('Create customer error:', error);
    res.status(500).json({ error: 'Failed to create customer' });
  }
});

// Update customer
router.patch('/:id', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('firstName').optional().trim().notEmpty(),
  body('lastName').optional().trim().notEmpty(),
  body('email').optional().isEmail().normalizeEmail(),
  body('phone').optional().trim().notEmpty(),
  body('address').optional().trim().notEmpty(),
  body('city').optional().trim().notEmpty(),
  body('state').optional().trim().notEmpty(),
  body('zipCode').optional().trim().notEmpty(),
  body('country').optional().trim(),
  body('dateOfBirth').optional().isISO8601(),
  body('creditScore').optional().isInt({ min: 300, max: 850 }),
  body('riskLevel').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
  body('status').optional().isIn(['ACTIVE', 'INACTIVE', 'SUSPENDED']),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;

    // Check if customer exists and belongs to user's tenant
    const existingCustomer = await prisma.customer.findUnique({
      where: { id }
    });

    if (!existingCustomer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (existingCustomer.tenantId !== req.user?.tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check email uniqueness if email is being updated
    if (req.body.email && req.body.email !== existingCustomer.email) {
      const emailExists = await prisma.customer.findUnique({
        where: { email: req.body.email }
      });

      if (emailExists) {
        return res.status(400).json({ error: 'Customer with this email already exists' });
      }
    }

    const updateData = { ...req.body };
    if (updateData.dateOfBirth) {
      updateData.dateOfBirth = new Date(updateData.dateOfBirth);
    }

    const customer = await prisma.customer.update({
      where: { id },
      data: updateData
    });

    res.json(customer);

  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({ error: 'Failed to update customer' });
  }
});

// Delete customer (soft delete by setting status to INACTIVE)
router.delete('/:id', [
  requireRole(['ADMIN', 'MANAGER'])
], async (req, res) => {
  try {
    const { id } = req.params;

    // Check if customer exists and belongs to user's tenant
    const existingCustomer = await prisma.customer.findUnique({
      where: { id },
      include: {
        loans: {
          where: {
            status: {
              in: ['APPROVED', 'DISBURSED', 'UNDER_REVIEW', 'SUBMITTED']
            }
          }
        }
      }
    });

    if (!existingCustomer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    if (existingCustomer.tenantId !== req.user?.tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check if customer has active loans
    if (existingCustomer.loans.length > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete customer with active loans' 
      });
    }

    const customer = await prisma.customer.update({
      where: { id },
      data: { status: 'INACTIVE' }
    });

    res.json({ message: 'Customer deactivated successfully' });

  } catch (error) {
    console.error('Delete customer error:', error);
    res.status(500).json({ error: 'Failed to delete customer' });
  }
});

// Get customer statistics
router.get('/:id/stats', async (req, res) => {
  try {
    const { id } = req.params;

    const customer = await prisma.customer.findUnique({
      where: { id },
      include: {
        loans: {
          include: {
            payments: true
          }
        }
      }
    });

    if (!customer || customer.tenantId !== req.user?.tenantId) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const stats = {
      totalLoans: customer.loans.length,
      activeLoans: customer.loans.filter(loan => 
        ['APPROVED', 'DISBURSED'].includes(loan.status)
      ).length,
      totalBorrowed: customer.loans.reduce((sum, loan) => 
        sum + parseFloat(loan.amount.toString()), 0
      ),
      totalOutstanding: customer.loans
        .filter(loan => ['APPROVED', 'DISBURSED'].includes(loan.status))
        .reduce((sum, loan) => 
          sum + parseFloat(loan.remainingBalance.toString()), 0
        ),
      totalPayments: customer.loans.reduce((sum, loan) => 
        sum + loan.payments.filter(payment => 
          payment.status === 'PAID'
        ).length, 0
      ),
      overduePayments: customer.loans.reduce((sum, loan) => 
        sum + loan.payments.filter(payment => 
          payment.status === 'LATE'
        ).length, 0
      )
    };

    res.json(stats);

  } catch (error) {
    console.error('Get customer stats error:', error);
    res.status(500).json({ error: 'Failed to fetch customer statistics' });
  }
});

export default router;