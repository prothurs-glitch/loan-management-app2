import express from 'express';
import { query, validationResult } from 'express-validator';
import { PrismaClient } from '@prisma/client';
import { requireRole } from '../middleware/auth';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as XLSX from 'xlsx';

const router = express.Router();
const prisma = new PrismaClient();

// Generate loan portfolio report
router.get('/portfolio', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR']),
  query('format').optional().isIn(['json', 'pdf', 'xlsx']),
  query('status').optional().isIn(['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'DECLINED', 'DISBURSED', 'CLOSED', 'DEFAULTED']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const format = req.query.format as string || 'json';
    const status = req.query.status as string;
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;

    const where: any = {
      tenantId: req.user?.tenantId
    };

    if (status) {
      where.status = status;
    }

    if (startDate || endDate) {
      where.applicationDate = {};
      if (startDate) {
        where.applicationDate.gte = new Date(startDate);
      }
      if (endDate) {
        where.applicationDate.lte = new Date(endDate);
      }
    }

    const loans = await prisma.loan.findMany({
      where,
      include: {
        customer: {
          select: {
            firstName: true,
            lastName: true,
            email: true,
            riskLevel: true,
          }
        },
        assignedOfficer: {
          select: {
            firstName: true,
            lastName: true,
          }
        },
        _count: {
          select: {
            payments: true,
          }
        }
      },
      orderBy: { applicationDate: 'desc' }
    });

    // Calculate summary statistics
    const summary = {
      totalLoans: loans.length,
      totalAmount: loans.reduce((sum, loan) => sum + parseFloat(loan.amount.toString()), 0),
      totalOutstanding: loans.reduce((sum, loan) => sum + parseFloat(loan.remainingBalance.toString()), 0),
      totalInterest: loans.reduce((sum, loan) => sum + parseFloat(loan.totalInterest.toString()), 0),
      averageAmount: loans.length > 0 ? 
        loans.reduce((sum, loan) => sum + parseFloat(loan.amount.toString()), 0) / loans.length : 0,
      averageInterestRate: loans.length > 0 ?
        loans.reduce((sum, loan) => sum + parseFloat(loan.interestRate.toString()), 0) / loans.length : 0,
      statusDistribution: loans.reduce((acc, loan) => {
        acc[loan.status] = (acc[loan.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      riskDistribution: loans.reduce((acc, loan) => {
        const riskLevel = loan.customer.riskLevel;
        acc[riskLevel] = (acc[riskLevel] || 0) + 1;
        return acc;
      }, {} as Record<string, number>)
    };

    if (format === 'pdf') {
      return generatePortfolioPDF(res, loans, summary);
    } else if (format === 'xlsx') {
      return generatePortfolioXLSX(res, loans, summary);
    }

    res.json({
      summary,
      loans
    });

  } catch (error) {
    console.error('Portfolio report error:', error);
    res.status(500).json({ error: 'Failed to generate portfolio report' });
  }
});

// Generate payment report
router.get('/payments', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR']),
  query('format').optional().isIn(['json', 'pdf', 'xlsx']),
  query('status').optional().isIn(['PENDING', 'PAID', 'LATE', 'PARTIAL', 'DEFAULTED']),
  query('startDate').optional().isISO8601(),
  query('endDate').optional().isISO8601(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const format = req.query.format as string || 'json';
    const status = req.query.status as string;
    const startDate = req.query.startDate as string;
    const endDate = req.query.endDate as string;

    const where: any = {
      loan: {
        tenantId: req.user?.tenantId
      }
    };

    if (status) {
      where.status = status;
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

    const payments = await prisma.payment.findMany({
      where,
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
          }
        }
      },
      orderBy: { dueDate: 'desc' }
    });

    // Calculate summary statistics
    const summary = {
      totalPayments: payments.length,
      totalAmount: payments.reduce((sum, payment) => sum + parseFloat(payment.amount.toString()), 0),
      totalPrincipal: payments.reduce((sum, payment) => sum + parseFloat(payment.principalAmount.toString()), 0),
      totalInterest: payments.reduce((sum, payment) => sum + parseFloat(payment.interestAmount.toString()), 0),
      totalLateFees: payments.reduce((sum, payment) => sum + (payment.lateFee ? parseFloat(payment.lateFee.toString()) : 0), 0),
      averagePayment: payments.length > 0 ?
        payments.reduce((sum, payment) => sum + parseFloat(payment.amount.toString()), 0) / payments.length : 0,
      statusDistribution: payments.reduce((acc, payment) => {
        acc[payment.status] = (acc[payment.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      paymentMethodDistribution: payments.reduce((acc, payment) => {
        if (payment.paymentMethod) {
          acc[payment.paymentMethod] = (acc[payment.paymentMethod] || 0) + 1;
        }
        return acc;
      }, {} as Record<string, number>)
    };

    if (format === 'pdf') {
      return generatePaymentPDF(res, payments, summary);
    } else if (format === 'xlsx') {
      return generatePaymentXLSX(res, payments, summary);
    }

    res.json({
      summary,
      payments
    });

  } catch (error) {
    console.error('Payment report error:', error);
    res.status(500).json({ error: 'Failed to generate payment report' });
  }
});

// Generate customer report
router.get('/customers', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR']),
  query('format').optional().isIn(['json', 'pdf', 'xlsx']),
  query('status').optional().isIn(['ACTIVE', 'INACTIVE', 'SUSPENDED']),
  query('riskLevel').optional().isIn(['LOW', 'MEDIUM', 'HIGH']),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const format = req.query.format as string || 'json';
    const status = req.query.status as string;
    const riskLevel = req.query.riskLevel as string;

    const where: any = {
      tenantId: req.user?.tenantId
    };

    if (status) {
      where.status = status;
    }

    if (riskLevel) {
      where.riskLevel = riskLevel;
    }

    const customers = await prisma.customer.findMany({
      where,
      include: {
        loans: {
          select: {
            id: true,
            status: true,
            amount: true,
            remainingBalance: true,
            interestRate: true,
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
    });

    // Calculate summary statistics
    const summary = {
      totalCustomers: customers.length,
      activeCustomers: customers.filter(c => c.status === 'ACTIVE').length,
      totalLoans: customers.reduce((sum, customer) => sum + customer.loans.length, 0),
      totalBorrowed: customers.reduce((sum, customer) => 
        sum + customer.loans.reduce((loanSum, loan) => loanSum + parseFloat(loan.amount.toString()), 0), 0
      ),
      totalOutstanding: customers.reduce((sum, customer) => 
        sum + customer.loans.reduce((loanSum, loan) => loanSum + parseFloat(loan.remainingBalance.toString()), 0), 0
      ),
      averageCreditScore: customers.filter(c => c.creditScore).length > 0 ?
        customers.filter(c => c.creditScore).reduce((sum, customer) => sum + (customer.creditScore || 0), 0) / 
        customers.filter(c => c.creditScore).length : 0,
      statusDistribution: customers.reduce((acc, customer) => {
        acc[customer.status] = (acc[customer.status] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      riskDistribution: customers.reduce((acc, customer) => {
        acc[customer.riskLevel] = (acc[customer.riskLevel] || 0) + 1;
        return acc;
      }, {} as Record<string, number>)
    };

    if (format === 'pdf') {
      return generateCustomerPDF(res, customers, summary);
    } else if (format === 'xlsx') {
      return generateCustomerXLSX(res, customers, summary);
    }

    res.json({
      summary,
      customers
    });

  } catch (error) {
    console.error('Customer report error:', error);
    res.status(500).json({ error: 'Failed to generate customer report' });
  }
});

// Generate risk analysis report
router.get('/risk-analysis', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR']),
  query('format').optional().isIn(['json', 'pdf']),
], async (req, res) => {
  try {
    const format = req.query.format as string || 'json';
    const tenantId = req.user?.tenantId!;

    // Get risk-related data
    const [
      customers,
      loans,
      payments,
      creditScores
    ] = await Promise.all([
      prisma.customer.findMany({
        where: { tenantId },
        select: {
          id: true,
          riskLevel: true,
          creditScore: true,
          status: true,
        }
      }),
      prisma.loan.findMany({
        where: { tenantId },
        include: {
          customer: {
            select: {
              riskLevel: true,
              creditScore: true,
            }
          }
        }
      }),
      prisma.payment.findMany({
        where: {
          loan: { tenantId }
        }
      }),
      prisma.customer.groupBy({
        by: ['creditScore'],
        where: { 
          tenantId,
          creditScore: { not: null }
        },
        _count: { id: true }
      })
    ]);

    // Risk analysis calculations
    const riskAnalysis = {
      customerRiskDistribution: customers.reduce((acc, customer) => {
        acc[customer.riskLevel] = (acc[customer.riskLevel] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),

      loanRiskExposure: loans.reduce((acc, loan) => {
        const riskLevel = loan.customer.riskLevel;
        if (!acc[riskLevel]) {
          acc[riskLevel] = { count: 0, amount: 0 };
        }
        acc[riskLevel].count += 1;
        acc[riskLevel].amount += parseFloat(loan.amount.toString());
        return acc;
      }, {} as Record<string, { count: number; amount: number }>),

      creditScoreRanges: {
        '300-579': customers.filter(c => c.creditScore && c.creditScore >= 300 && c.creditScore <= 579).length,
        '580-669': customers.filter(c => c.creditScore && c.creditScore >= 580 && c.creditScore <= 669).length,
        '670-739': customers.filter(c => c.creditScore && c.creditScore >= 670 && c.creditScore <= 739).length,
        '740-799': customers.filter(c => c.creditScore && c.creditScore >= 740 && c.creditScore <= 799).length,
        '800-850': customers.filter(c => c.creditScore && c.creditScore >= 800 && c.creditScore <= 850).length,
      },

      paymentDelinquencyByRisk: {
        LOW: payments.filter(p => p.status === 'LATE' && p.loan.customer.riskLevel === 'LOW').length,
        MEDIUM: payments.filter(p => p.status === 'LATE' && p.loan.customer.riskLevel === 'MEDIUM').length,
        HIGH: payments.filter(p => p.status === 'LATE' && p.loan.customer.riskLevel === 'HIGH').length,
      },

      defaultRates: {
        LOW: loans.filter(l => l.customer.riskLevel === 'LOW' && l.status === 'DEFAULTED').length / 
              loans.filter(l => l.customer.riskLevel === 'LOW').length * 100,
        MEDIUM: loans.filter(l => l.customer.riskLevel === 'MEDIUM' && l.status === 'DEFAULTED').length /
                loans.filter(l => l.customer.riskLevel === 'MEDIUM').length * 100,
        HIGH: loans.filter(l => l.customer.riskLevel === 'HIGH' && l.status === 'DEFAULTED').length /
              loans.filter(l => l.customer.riskLevel === 'HIGH').length * 100,
      }
    };

    if (format === 'pdf') {
      return generateRiskPDF(res, riskAnalysis);
    }

    res.json(riskAnalysis);

  } catch (error) {
    console.error('Risk analysis report error:', error);
    res.status(500).json({ error: 'Failed to generate risk analysis report' });
  }
});

// Helper functions for PDF generation
async function generatePortfolioPDF(res, loans, summary) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]); // A4 size
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const { width, height } = page.getSize();

  // Title
  page.drawText('Loan Portfolio Report', {
    x: 50,
    y: height - 50,
    size: 20,
    font,
    color: rgb(0, 0, 0),
  });

  // Summary
  let yPos = height - 100;
  const summaryText = [
    `Total Loans: ${summary.totalLoans}`,
    `Total Amount: $${summary.totalAmount.toFixed(2)}`,
    `Total Outstanding: $${summary.totalOutstanding.toFixed(2)}`,
    `Average Amount: $${summary.averageAmount.toFixed(2)}`,
    `Average Interest Rate: ${summary.averageInterestRate.toFixed(2)}%`
  ];

  summaryText.forEach(text => {
    page.drawText(text, {
      x: 50,
      y: yPos,
      size: 12,
      font,
      color: rgb(0, 0, 0),
    });
    yPos -= 20;
  });

  // Generate PDF buffer
  const pdfBytes = await pdfDoc.save();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=portfolio-report.pdf');
  res.send(Buffer.from(pdfBytes));
}

async function generatePaymentPDF(res, payments, summary) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const { height } = page.getSize();

  page.drawText('Payment Report', {
    x: 50,
    y: height - 50,
    size: 20,
    font,
    color: rgb(0, 0, 0),
  });

  let yPos = height - 100;
  const summaryText = [
    `Total Payments: ${summary.totalPayments}`,
    `Total Amount: $${summary.totalAmount.toFixed(2)}`,
    `Total Principal: $${summary.totalPrincipal.toFixed(2)}`,
    `Total Interest: $${summary.totalInterest.toFixed(2)}`,
    `Average Payment: $${summary.averagePayment.toFixed(2)}`
  ];

  summaryText.forEach(text => {
    page.drawText(text, {
      x: 50,
      y: yPos,
      size: 12,
      font,
      color: rgb(0, 0, 0),
    });
    yPos -= 20;
  });

  const pdfBytes = await pdfDoc.save();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=payment-report.pdf');
  res.send(Buffer.from(pdfBytes));
}

async function generateCustomerPDF(res, customers, summary) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const { height } = page.getSize();

  page.drawText('Customer Report', {
    x: 50,
    y: height - 50,
    size: 20,
    font,
    color: rgb(0, 0, 0),
  });

  let yPos = height - 100;
  const summaryText = [
    `Total Customers: ${summary.totalCustomers}`,
    `Active Customers: ${summary.activeCustomers}`,
    `Total Loans: ${summary.totalLoans}`,
    `Total Borrowed: $${summary.totalBorrowed.toFixed(2)}`,
    `Average Credit Score: ${summary.averageCreditScore.toFixed(0)}`
  ];

  summaryText.forEach(text => {
    page.drawText(text, {
      x: 50,
      y: yPos,
      size: 12,
      font,
      color: rgb(0, 0, 0),
    });
    yPos -= 20;
  });

  const pdfBytes = await pdfDoc.save();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=customer-report.pdf');
  res.send(Buffer.from(pdfBytes));
}

async function generateRiskPDF(res, riskAnalysis) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const { height } = page.getSize();

  page.drawText('Risk Analysis Report', {
    x: 50,
    y: height - 50,
    size: 20,
    font,
    color: rgb(0, 0, 0),
  });

  let yPos = height - 100;
  const riskText = [
    'Customer Risk Distribution:',
    `Low Risk: ${riskAnalysis.customerRiskDistribution.LOW || 0}`,
    `Medium Risk: ${riskAnalysis.customerRiskDistribution.MEDIUM || 0}`,
    `High Risk: ${riskAnalysis.customerRiskDistribution.HIGH || 0}`,
    '',
    'Default Rates:',
    `Low Risk: ${riskAnalysis.defaultRates.LOW?.toFixed(2) || '0.00'}%`,
    `Medium Risk: ${riskAnalysis.defaultRates.MEDIUM?.toFixed(2) || '0.00'}%`,
    `High Risk: ${riskAnalysis.defaultRates.HIGH?.toFixed(2) || '0.00'}%`
  ];

  riskText.forEach(text => {
    page.drawText(text, {
      x: 50,
      y: yPos,
      size: 12,
      font,
      color: rgb(0, 0, 0),
    });
    yPos -= 20;
  });

  const pdfBytes = await pdfDoc.save();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename=risk-analysis.pdf');
  res.send(Buffer.from(pdfBytes));
}

// Excel generation helper functions
function generatePortfolioXLSX(res, loans, summary) {
  const workbook = XLSX.utils.book_new();
  
  const summaryData = [
    ['Metric', 'Value'],
    ['Total Loans', summary.totalLoans],
    ['Total Amount', summary.totalAmount],
    ['Total Outstanding', summary.totalOutstanding],
    ['Average Amount', summary.averageAmount],
    ['Average Interest Rate', summary.averageInterestRate]
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  const loanData = [
    ['Loan Number', 'Customer', 'Amount', 'Interest Rate', 'Term', 'Status', 'Outstanding']
  ];

  loans.forEach(loan => {
    loanData.push([
      loan.loanNumber,
      `${loan.customer.firstName} ${loan.customer.lastName}`,
      parseFloat(loan.amount.toString()),
      parseFloat(loan.interestRate.toString()),
      loan.term,
      loan.status,
      parseFloat(loan.remainingBalance.toString())
    ]);
  });

  const loansSheet = XLSX.utils.aoa_to_sheet(loanData);
  XLSX.utils.book_append_sheet(workbook, loansSheet, 'Loans');

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=portfolio-report.xlsx');
  res.send(buffer);
}

function generatePaymentXLSX(res, payments, summary) {
  const workbook = XLSX.utils.book_new();
  
  const summaryData = [
    ['Metric', 'Value'],
    ['Total Payments', summary.totalPayments],
    ['Total Amount', summary.totalAmount],
    ['Total Principal', summary.totalPrincipal],
    ['Total Interest', summary.totalInterest],
    ['Average Payment', summary.averagePayment]
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  const paymentData = [
    ['Payment Number', 'Customer', 'Amount', 'Due Date', 'Paid Date', 'Status', 'Payment Method']
  ];

  payments.forEach(payment => {
    paymentData.push([
      payment.paymentNumber,
      `${payment.loan.customer.firstName} ${payment.loan.customer.lastName}`,
      parseFloat(payment.amount.toString()),
      payment.dueDate.toISOString().split('T')[0],
      payment.paidDate ? payment.paidDate.toISOString().split('T')[0] : '',
      payment.status,
      payment.paymentMethod || ''
    ]);
  });

  const paymentsSheet = XLSX.utils.aoa_to_sheet(paymentData);
  XLSX.utils.book_append_sheet(workbook, paymentsSheet, 'Payments');

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=payment-report.xlsx');
  res.send(buffer);
}

function generateCustomerXLSX(res, customers, summary) {
  const workbook = XLSX.utils.book_new();
  
  const summaryData = [
    ['Metric', 'Value'],
    ['Total Customers', summary.totalCustomers],
    ['Active Customers', summary.activeCustomers],
    ['Total Loans', summary.totalLoans],
    ['Total Borrowed', summary.totalBorrowed],
    ['Average Credit Score', summary.averageCreditScore]
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  const customerData = [
    ['Name', 'Email', 'Phone', 'Risk Level', 'Credit Score', 'Status', 'Loan Count']
  ];

  customers.forEach(customer => {
    customerData.push([
      `${customer.firstName} ${customer.lastName}`,
      customer.email,
      customer.phone,
      customer.riskLevel,
      customer.creditScore || '',
      customer.status,
      customer.loans.length
    ]);
  });

  const customersSheet = XLSX.utils.aoa_to_sheet(customerData);
  XLSX.utils.book_append_sheet(workbook, customersSheet, 'Customers');

  const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename=customer-report.xlsx');
  res.send(buffer);
}

export default router;