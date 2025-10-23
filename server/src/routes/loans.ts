import express from 'express';
import { body, query, validationResult } from 'express-validator';
import { PrismaClient } from '@prisma/client';
import { requireRole } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

// Get all loans with filtering and pagination
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('status').optional().isIn(['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'DECLINED', 'DISBURSED', 'CLOSED', 'DEFAULTED']),
  query('customerId').optional().isString(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const status = req.query.status as string;
    const customerId = req.query.customerId as string;

    const skip = (page - 1) * limit;

    const where: any = {};
    
    if (req.user?.role !== 'ADMIN' && req.user?.role !== 'MANAGER') {
      where.assignedOfficerId = req.user?.id;
    }

    if (status) {
      where.status = status;
    }

    if (customerId) {
      where.customerId = customerId;
    }

    const [loans, total] = await Promise.all([
      prisma.loan.findMany({
        where,
        skip,
        take: limit,
        include: {
          customer: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true,
            }
          },
          assignedOfficer: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            }
          },
          payments: {
            select: {
              id: true,
              amount: true,
              dueDate: true,
              paidDate: true,
              status: true,
            }
          }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.loan.count({ where })
    ]);

    res.json({
      loans,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Get loans error:', error);
    res.status(500).json({ error: 'Failed to fetch loans' });
  }
});

// Get single loan
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const loan = await prisma.loan.findUnique({
      where: { id },
      include: {
        customer: {
          include: {
            creditChecks: {
              orderBy: { checkedAt: 'desc' },
              take: 1
            }
          }
        },
        assignedOfficer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          }
        },
        payments: {
          orderBy: { dueDate: 'asc' }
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
        approvalWorkflows: {
          include: {
            approver: {
              select: {
                firstName: true,
                lastName: true,
                role: true,
              }
            }
          },
          orderBy: { step: 'asc' }
        }
      }
    });

    if (!loan) {
      return res.status(404).json({ error: 'Loan not found' });
    }

    res.json(loan);

  } catch (error) {
    console.error('Get loan error:', error);
    res.status(500).json({ error: 'Failed to fetch loan' });
  }
});

// Create new loan
router.post('/', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('customerId').isString(),
  body('amount').isDecimal({ decimal_digits: '0,2' }),
  body('interestRate').isDecimal({ decimal_digits: '0,4' }),
  body('term').isInt({ min: 1, max: 360 }),
  body('purpose').trim().notEmpty(),
  body('description').optional().trim(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { customerId, amount, interestRate, term, purpose, description } = req.body;

    // Calculate loan details
    const monthlyRate = parseFloat(interestRate) / 100 / 12;
    const monthlyPayment = (parseFloat(amount) * monthlyRate * Math.pow(1 + monthlyRate, term)) / 
                          (Math.pow(1 + monthlyRate, term) - 1);
    
    const maturityDate = new Date();
    maturityDate.setMonth(maturityDate.getMonth() + term);

    const totalInterest = (monthlyPayment * term) - parseFloat(amount);

    // Generate loan number
    const loanCount = await prisma.loan.count();
    const loanNumber = `LOAN-${new Date().getFullYear()}-${(loanCount + 1).toString().padStart(6, '0')}`;

    const loan = await prisma.loan.create({
      data: {
        loanNumber,
        amount: parseFloat(amount),
        interestRate: parseFloat(interestRate),
        term,
        purpose,
        description,
        maturityDate,
        monthlyPayment: Math.round(monthlyPayment * 100) / 100,
        remainingBalance: parseFloat(amount),
        totalInterest: Math.round(totalInterest * 100) / 100,
        assignedOfficerId: req.user?.id,
        tenantId: req.user?.tenantId!,
        customerId,
        status: 'DRAFT'
      },
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
          }
        }
      }
    });

    res.status(201).json(loan);

  } catch (error) {
    console.error('Create loan error:', error);
    res.status(500).json({ error: 'Failed to create loan' });
  }
});

// Update loan status
router.patch('/:id/status', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('status').isIn(['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'DECLINED', 'DISBURSED', 'CLOSED', 'DEFAULTED']),
  body('comments').optional().trim(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { status, comments } = req.body;

    const loan = await prisma.loan.findUnique({ where: { id } });
    
    if (!loan) {
      return res.status(404).json({ error: 'Loan not found' });
    }

    const updateData: any = { status };

    // Set approval date if approving
    if (status === 'APPROVED') {
      updateData.approvalDate = new Date();
    }

    // Set disbursement date if disbursing
    if (status === 'DISBURSED') {
      updateData.disbursementDate = new Date();
    }

    const updatedLoan = await prisma.loan.update({
      where: { id },
      data: updateData,
      include: {
        customer: true,
        assignedOfficer: {
          select: {
            firstName: true,
            lastName: true,
          }
        }
      }
    });

    // Create approval workflow entry
    if (['APPROVED', 'DECLINED', 'UNDER_REVIEW'].includes(status)) {
      const workflowStep = await prisma.approvalWorkflow.count({
        where: { loanId: id }
      }) + 1;

      await prisma.approvalWorkflow.create({
        data: {
          loanId: id,
          approverId: req.user?.id!,
          step: workflowStep,
          status: status === 'APPROVED' ? 'APPROVED' : 
                 status === 'DECLINED' ? 'REJECTED' : 'PENDING',
          comments,
        }
      });
    }

    res.json(updatedLoan);

  } catch (error) {
    console.error('Update loan status error:', error);
    res.status(500).json({ error: 'Failed to update loan status' });
  }
});

// Assign loan to officer
router.patch('/:id/assign', [
  requireRole(['ADMIN', 'MANAGER']),
  body('officerId').isString(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { officerId } = req.body;

    // Verify officer exists and belongs to same tenant
    const officer = await prisma.user.findUnique({
      where: { id: officerId }
    });

    if (!officer || officer.tenantId !== req.user?.tenantId) {
      return res.status(400).json({ error: 'Invalid officer' });
    }

    const loan = await prisma.loan.update({
      where: { id },
      data: { assignedOfficerId: officerId },
      include: {
        customer: true,
        assignedOfficer: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          }
        }
      }
    });

    res.json(loan);

  } catch (error) {
    console.error('Assign loan error:', error);
    res.status(500).json({ error: 'Failed to assign loan' });
  }
});

export default router;