import express from 'express';
import { body, query, validationResult } from 'express-validator';
import { PrismaClient } from '@prisma/client';
import { requireRole } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

// Get all payments with filtering and pagination
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['PENDING', 'PAID', 'LATE', 'PARTIAL', 'DEFAULTED']),
  query('loanId').optional().isString(),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const status = req.query.status as string;
    const loanId = req.query.loanId as string;
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;

    const skip = (page - 1) * limit;

    const where: any = {
      loan: {
        tenantId: req.user?.tenantId
      }
    };

    if (status) {
      where.status = status;
    }

    if (loanId) {
      where.loanId = loanId;
    }

    if (startDate || endDate) {
      where.dueDate = {};
      if (startDate) {
        where.dueDate.gte = new Date(startDate);
      }
      if (endDate) {
        where.dueDate.lte = new Date(endDate);
      }
    }

    const [payments, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        skip,
        take: limit,
        include: {
          loan: {
            select: {
              id: true,
              loanNumber: true,
              customer: {
                select: {
                  firstName: true,
                  lastName: true,
                  email: true,
                }
              }
            }
          },
          processedBy: {
            select: {
              firstName: true,
              lastName: true,
            }
          }
        },
        orderBy: { dueDate: 'desc' }
      }),
      prisma.payment.count({ where })
    ]);

    res.json({
      payments,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Get payments error:', error);
    res.status(500).json({ error: 'Failed to fetch payments' });
  }
});

// Get single payment
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        loan: {
          include: {
            customer: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
              }
            }
          }
        },
        processedBy: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
          }
        }
      }
    });

    if (!payment) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    // Ensure payment belongs to user's tenant
    if (payment.loan.tenantId !== req.user?.tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(payment);

  } catch (error) {
    console.error('Get payment error:', error);
    res.status(500).json({ error: 'Failed to fetch payment' });
  }
});

// Create payment schedule for a loan
router.post('/schedule/:loanId', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER'])
], async (req, res) => {
  try {
    const { loanId } = req.params;

    const loan = await prisma.loan.findUnique({
      where: { id: loanId },
      include: {
        payments: true
      }
    });

    if (!loan || loan.tenantId !== req.user?.tenantId) {
      return res.status(404).json({ error: 'Loan not found' });
    }

    // Check if payment schedule already exists
    if (loan.payments.length > 0) {
      return res.status(400).json({ error: 'Payment schedule already exists for this loan' });
    }

    // Generate payment schedule
    const payments = [];
    const monthlyPayment = parseFloat(loan.monthlyPayment.toString());
    const interestRate = parseFloat(loan.interestRate.toString()) / 100 / 12;
    let remainingBalance = parseFloat(loan.remainingBalance.toString());

    for (let i = 1; i <= loan.term; i++) {
      const interestAmount = remainingBalance * interestRate;
      const principalAmount = monthlyPayment - interestAmount;
      remainingBalance -= principalAmount;

      const dueDate = new Date();
      dueDate.setMonth(dueDate.getMonth() + i);

      const paymentNumber = `${loan.loanNumber}-PAY-${i.toString().padStart(3, '0')}`;

      payments.push({
        paymentNumber,
        amount: monthlyPayment,
        dueDate,
        status: 'PENDING',
        principalAmount: Math.round(principalAmount * 100) / 100,
        interestAmount: Math.round(interestAmount * 100) / 100,
        loanId,
      });
    }

    // Create all payments
    const createdPayments = await prisma.payment.createMany({
      data: payments
    });

    res.json({ 
      message: 'Payment schedule created successfully',
      paymentsCreated: payments.length 
    });

  } catch (error) {
    console.error('Create payment schedule error:', error);
    res.status(500).json({ error: 'Failed to create payment schedule' });
  }
});

// Record payment
router.post('/', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('loanId').isString(),
  body('amount').isDecimal({ decimal_digits: '0,2' }),
  body('paymentMethod').isIn(['CHECK', 'WIRE_TRANSFER', 'ACH', 'CREDIT_CARD', 'CASH']),
  body('referenceNumber').optional().trim(),
  body('notes').optional().trim(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { loanId, amount, paymentMethod, referenceNumber, notes } = req.body;

    const loan = await prisma.loan.findUnique({
      where: { id: loanId },
      include: {
        payments: {
          where: { status: 'PENDING' },
          orderBy: { dueDate: 'asc' }
        }
      }
    });

    if (!loan || loan.tenantId !== req.user?.tenantId) {
      return res.status(404).json({ error: 'Loan not found' });
    }

    const pendingPayment = loan.payments[0];
    if (!pendingPayment) {
      return res.status(400).json({ error: 'No pending payments found' });
    }

    const paymentAmount = parseFloat(amount);
    const expectedAmount = parseFloat(pendingPayment.amount.toString());

    // Check if payment amount is valid
    if (paymentAmount < (expectedAmount * 0.01)) { // At least 1% of expected payment
      return res.status(400).json({ error: 'Payment amount is too small' });
    }

    // Update payment
    const updateData: any = {
      status: paymentAmount >= expectedAmount ? 'PAID' : 'PARTIAL',
      paidDate: new Date(),
      paymentMethod,
      referenceNumber,
      notes,
      processedById: req.user?.id
    };

    const updatedPayment = await prisma.payment.update({
      where: { id: pendingPayment.id },
      data: updateData
    });

    // Update loan remaining balance if fully paid
    if (updateData.status === 'PAID') {
      const newBalance = parseFloat(loan.remainingBalance.toString()) - 
                        parseFloat(pendingPayment.principalAmount.toString());

      await prisma.loan.update({
        where: { id: loanId },
        data: { remainingBalance: Math.max(0, newBalance) }
      });

      // Check if loan is fully paid
      if (newBalance <= 0.01) {
        await prisma.loan.update({
          where: { id: loanId },
          data: { status: 'CLOSED' }
        });
      }
    }

    res.json(updatedPayment);

  } catch (error) {
    console.error('Record payment error:', error);
    res.status(500).json({ error: 'Failed to record payment' });
  }
});

// Update payment status
router.patch('/:id/status', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('status').isIn(['PENDING', 'PAID', 'LATE', 'PARTIAL', 'DEFAULTED']),
  body('comments').optional().trim(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { status, comments } = req.body;

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: {
        loan: true
      }
    });

    if (!payment || payment.loan.tenantId !== req.user?.tenantId) {
      return res.status(404).json({ error: 'Payment not found' });
    }

    const updateData: any = { status };

    // Set paid date if marking as paid
    if (status === 'PAID' && !payment.paidDate) {
      updateData.paidDate = new Date();
      updateData.processedById = req.user?.id;
    }

    // Calculate late fee if marking as late
    if (status === 'LATE' && new Date() > payment.dueDate) {
      const daysLate = Math.ceil((new Date().getTime() - payment.dueDate.getTime()) / (1000 * 3600 * 24));
      const lateFeeRate = 0.05; // 5% late fee
      const baseAmount = parseFloat(payment.amount.toString());
      updateData.lateFee = Math.round(baseAmount * lateFeeRate * 100) / 100;
    }

    const updatedPayment = await prisma.payment.update({
      where: { id },
      data: updateData
    });

    res.json(updatedPayment);

  } catch (error) {
    console.error('Update payment status error:', error);
    res.status(500).json({ error: 'Failed to update payment status' });
  }
});

// Get payment analytics
router.get('/analytics/summary', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR'])
], async (req, res) => {
  try {
    const { period = '30d' } = req.query;

    let startDate = new Date();
    switch (period) {
      case '7d':
        startDate.setDate(startDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(startDate.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(startDate.getDate() - 90);
        break;
      case '1y':
        startDate.setFullYear(startDate.getFullYear() - 1);
        break;
    }

    const analytics = await prisma.payment.groupBy({
      by: ['status'],
      where: {
        loan: {
          tenantId: req.user?.tenantId
        },
        dueDate: {
          gte: startDate
        }
      },
      _sum: {
        amount: true,
        principalAmount: true,
        interestAmount: true,
        lateFee: true,
      },
      _count: {
        id: true,
      }
    });

    const totalAnalytics = await prisma.payment.aggregate({
      where: {
        loan: {
          tenantId: req.user?.tenantId
        },
        dueDate: {
          gte: startDate
        }
      },
      _sum: {
        amount: true,
        principalAmount: true,
        interestAmount: true,
        lateFee: true,
      },
      _count: {
        id: true,
      }
    });

    res.json({
      period,
      summary: analytics,
      totals: totalAnalytics
    });

  } catch (error) {
    console.error('Get payment analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch payment analytics' });
  }
});

export default router;