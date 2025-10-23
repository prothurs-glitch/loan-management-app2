import express from 'express';
import { query, validationResult } from 'express-validator';
import { PrismaClient } from '@prisma/client';
import { requireRole } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

// Get dashboard overview statistics
router.get('/overview', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER', 'AUDITOR']),
  query('period').optional().isIn(['7d', '30d', '90d', '1y'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const period = req.query.period as string || '30d';
    
    // Calculate date range
    const endDate = new Date();
    const startDate = new Date();
    
    switch (period) {
      case '7d':
        startDate.setDate(endDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(endDate.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(endDate.getDate() - 90);
        break;
      case '1y':
        startDate.setFullYear(endDate.getFullYear() - 1);
        break;
    }

    const tenantId = req.user?.tenantId!;

    // Parallel queries for performance
    const [
      totalLoans,
      activeLoans,
      totalCustomers,
      totalOutstanding,
      monthlyRevenue,
      newLoans,
      pendingApprovals,
      overduePayments,
      loanStats,
      paymentStats,
      recentActivity
    ] = await Promise.all([
      // Total loans count
      prisma.loan.count({
        where: { tenantId }
      }),

      // Active loans count
      prisma.loan.count({
        where: { 
          tenantId,
          status: { in: ['APPROVED', 'DISBURSED'] }
        }
      }),

      // Total customers count
      prisma.customer.count({
        where: { tenantId, status: 'ACTIVE' }
      }),

      // Total outstanding amount
      prisma.loan.aggregate({
        where: { 
          tenantId,
          status: { in: ['APPROVED', 'DISBURSED'] }
        },
        _sum: { remainingBalance: true }
      }),

      // Monthly revenue (interest + principal)
      prisma.payment.aggregate({
        where: {
          loan: { tenantId },
          status: 'PAID',
          paidDate: {
            gte: startDate,
            lte: endDate
          }
        },
        _sum: { amount: true }
      }),

      // New loans in period
      prisma.loan.count({
        where: {
          tenantId,
          applicationDate: {
            gte: startDate,
            lte: endDate
          }
        }
      }),

      // Pending approvals
      prisma.loan.count({
        where: {
          tenantId,
          status: { in: ['SUBMITTED', 'UNDER_REVIEW'] }
        }
      }),

      // Overdue payments
      prisma.payment.count({
        where: {
          loan: { tenantId },
          status: { in: ['PENDING', 'LATE'] },
          dueDate: { lt: new Date() }
        }
      }),

      // Loan status distribution
      prisma.loan.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: { id: true },
        _sum: { amount: true }
      }),

      // Payment status distribution
      prisma.payment.groupBy({
        by: ['status'],
        where: { loan: { tenantId } },
        _count: { id: true },
        _sum: { amount: true }
      }),

      // Recent activity
      prisma.auditLog.findMany({
        where: {
          user: { tenantId },
        },
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
            }
          }
        }
      })
    ]);

    // Calculate derived metrics
    const defaultRate = totalLoans > 0 ? 
      (loanStats.find(s => s.status === 'DEFAULTED')?._count.id || 0) / totalLoans * 100 : 0;

    const approvalRate = newLoans > 0 ? 
      (loanStats.find(s => s.status === 'APPROVED')?._count.id || 0) / newLoans * 100 : 0;

    const averageLoanAmount = totalLoans > 0 ? 
      loanStats.reduce((sum, stat) => sum + (stat._sum.amount?.toNumber() || 0), 0) / totalLoans : 0;

    const overview = {
      period,
      totals: {
        loans: totalLoans,
        activeLoans,
        customers: totalCustomers,
        outstanding: totalOutstanding._sum.remainingBalance?.toNumber() || 0,
        revenue: monthlyRevenue._sum.amount?.toNumber() || 0,
        newLoans,
        pendingApprovals,
        overduePayments,
      },
      metrics: {
        defaultRate: Math.round(defaultRate * 100) / 100,
        approvalRate: Math.round(approvalRate * 100) / 100,
        averageLoanAmount: Math.round(averageLoanAmount * 100) / 100,
      },
      distributions: {
        loans: loanStats.map(stat => ({
          status: stat.status,
          count: stat._count.id,
          amount: stat._sum.amount?.toNumber() || 0
        })),
        payments: paymentStats.map(stat => ({
          status: stat.status,
          count: stat._count.id,
          amount: stat._sum.amount?.toNumber() || 0
        }))
      },
      recentActivity
    };

    res.json(overview);

  } catch (error) {
    console.error('Dashboard overview error:', error);
    res.status(500).json({ error: 'Failed to fetch dashboard overview' });
  }
});

// Get loan trends chart data
router.get('/trends', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR']),
  query('type').optional().isIn(['loans', 'payments', 'revenue']),
  query('period').optional().isIn(['7d', '30d', '90d', '1y'])
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const type = req.query.type as string || 'loans';
    const period = req.query.period as string || '30d';
    
    const endDate = new Date();
    const startDate = new Date();
    
    switch (period) {
      case '7d':
        startDate.setDate(endDate.getDate() - 7);
        break;
      case '30d':
        startDate.setDate(endDate.getDate() - 30);
        break;
      case '90d':
        startDate.setDate(endDate.getDate() - 90);
        break;
      case '1y':
        startDate.setFullYear(endDate.getFullYear() - 1);
        break;
    }

    const tenantId = req.user?.tenantId!;
    const data = [];

    // Generate date range
    const currentDate = new Date(startDate);
    while (currentDate <= endDate) {
      const nextDate = new Date(currentDate);
      nextDate.setDate(nextDate.getDate() + 1);

      let value = 0;
      let count = 0;

      if (type === 'loans') {
        const loans = await prisma.loan.findMany({
          where: {
            tenantId,
            applicationDate: {
              gte: currentDate,
              lt: nextDate
            }
          },
          select: { amount: true }
        });
        
        value = loans.reduce((sum, loan) => sum + loan.amount.toNumber(), 0);
        count = loans.length;

      } else if (type === 'payments') {
        const payments = await prisma.payment.findMany({
          where: {
            loan: { tenantId },
            dueDate: {
              gte: currentDate,
              lt: nextDate
            }
          },
          select: { amount: true, status: true }
        });
        
        value = payments.reduce((sum, payment) => sum + payment.amount.toNumber(), 0);
        count = payments.filter(p => p.status === 'PAID').length;

      } else if (type === 'revenue') {
        const revenue = await prisma.payment.aggregate({
          where: {
            loan: { tenantId },
            status: 'PAID',
            paidDate: {
              gte: currentDate,
              lt: nextDate
            }
          },
          _sum: { amount: true }
        });
        
        value = revenue._sum.amount?.toNumber() || 0;
        count = 1;
      }

      data.push({
        date: currentDate.toISOString().split('T')[0],
        value: Math.round(value * 100) / 100,
        count
      });

      currentDate.setDate(currentDate.getDate() + 1);
    }

    res.json({
      type,
      period,
      data
    });

  } catch (error) {
    console.error('Dashboard trends error:', error);
    res.status(500).json({ error: 'Failed to fetch trends data' });
  }
});

// Get risk analytics
router.get('/risk', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR'])
], async (req, res) => {
  try {
    const tenantId = req.user?.tenantId!;

    const [
      riskDistribution,
      defaultPredictions,
      creditScoreDistribution,
      latePaymentTrends
    ] = await Promise.all([
      // Risk level distribution
      prisma.customer.groupBy({
        by: ['riskLevel'],
        where: { tenantId },
        _count: { id: true }
      }),

      // Loans by risk level
      prisma.loan.groupBy({
        by: ['status'],
        where: {
          tenantId,
          customer: {
            riskLevel: { in: ['LOW', 'MEDIUM', 'HIGH'] }
          }
        },
        _count: { id: true },
        _sum: { amount: true }
      }),

      // Credit score distribution
      prisma.customer.groupBy({
        by: ['creditScore'],
        where: { 
          tenantId,
          creditScore: { not: null }
        },
        _count: { id: true }
      }),

      // Late payment trends by risk level
      prisma.payment.groupBy({
        by: ['status'],
        where: {
          loan: {
            tenantId,
            status: { in: ['APPROVED', 'DISBURSED'] }
          }
        },
        _count: { id: true },
        _sum: { amount: true }
      })
    ]);

    const riskAnalytics = {
      riskDistribution: riskDistribution.map(item => ({
        riskLevel: item.riskLevel,
        count: item._count.id
      })),
      
      loanRiskExposure: loanRiskExposure = loanRiskExposure.map(item => ({
        status: item.status,
        count: item._count.id,
        amount: item._sum.amount?.toNumber() || 0
      })),
      
      creditScoreDistribution: creditScoreDistribution
        .filter(item => item.creditScore)
        .sort((a, b) => (a.creditScore || 0) - (b.creditScore || 0))
        .map(item => ({
          scoreRange: `${item.creditScore}`,
          count: item._count.id
        })),
      
      paymentRiskMetrics: paymentRiskMetrics.map(item => ({
        status: item.status,
        count: item._count.id,
        amount: item._sum.amount?.toNumber() || 0
      }))
    };

    res.json(riskAnalytics);

  } catch (error) {
    console.error('Risk analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch risk analytics' });
  }
});

// Get performance metrics
router.get('/performance', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR'])
], async (req, res) => {
  try {
    const tenantId = req.user?.tenantId!;
    
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [
      loanProcessingTime,
      approvalRates,
      collectionRates,
      portfolioGrowth,
      officerPerformance
    ] = await Promise.all([
      // Average loan processing time
      prisma.loan.aggregate({
        where: {
          tenantId,
          status: { in: ['APPROVED', 'DECLINED'] },
          approvalDate: { not: null }
        },
        _avg: {
          // Calculate days between application and approval
          // This would need a computed field in a real implementation
        }
      }),

      // Approval rates by month
      prisma.loan.groupBy({
        by: ['status'],
        where: {
          tenantId,
          applicationDate: { gte: thirtyDaysAgo }
        },
        _count: { id: true }
      }),

      // Collection rates
      prisma.payment.groupBy({
        by: ['status'],
        where: {
          loan: { tenantId }
        },
        _count: { id: true }
      }),

      // Portfolio growth
      prisma.loan.groupBy({
        by: ['status'],
        where: {
          tenantId,
          createdAt: { gte: thirtyDaysAgo }
        },
        _count: { id: true },
        _sum: { amount: true }
      }),

      // Officer performance
      prisma.loan.groupBy({
        by: ['assignedOfficerId'],
        where: {
          tenantId,
          assignedOfficerId: { not: null }
        },
        _count: { id: true },
        _sum: { amount: true }
      })
    ]);

    const performance = {
      processingTime: {
        average: 0, // Would be calculated from actual data
      },
      approvalRates: approvalRates.map(item => ({
        status: item.status,
        count: item._count.id
      })),
      collectionRates: collectionRates.map(item => ({
        status: item.status,
        count: item._count.id
      })),
      portfolioGrowth: portfolioGrowth.map(item => ({
        status: item.status,
        count: item._count.id,
        amount: item._sum.amount?.toNumber() || 0
      })),
      officerPerformance: officerPerformance.map(item => ({
        officerId: item.assignedOfficerId,
        loansAssigned: item._count.id,
        totalAmount: item._sum.amount?.toNumber() || 0
      }))
    };

    res.json(performance);

  } catch (error) {
    console.error('Performance metrics error:', error);
    res.status(500).json({ error: 'Failed to fetch performance metrics' });
  }
});

export default router;