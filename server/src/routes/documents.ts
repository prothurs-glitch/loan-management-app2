import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { body, query, validationResult } from 'express-validator';
import { PrismaClient } from '@prisma/client';
import { requireRole } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = process.env.UPLOAD_DIR || './uploads';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: parseInt(process.env.MAX_FILE_SIZE || '52428800') // 50MB default
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|pdf|doc|docx|xls|xlsx|txt/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (mimetype && extname) {
      return cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only images, PDFs, and office documents are allowed.'));
    }
  }
});

// Get all documents with filtering and pagination
router.get('/', [
  query('page').optional().isInt({ min: 1 }),
  query('limit').optional().isInt({ min: 1, max: 100 }),
  query('category').optional().isIn(['APPLICATION', 'IDENTIFICATION', 'INCOME_VERIFICATION', 'BANK_STATEMENTS', 'ASSETS', 'INSURANCE', 'LEGAL', 'COMMUNICATION', 'OTHER']),
  query('status').optional().isIn(['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED']),
  query('loanId').optional().isString(),
  query('customerId').optional().isString(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const category = req.query.category as string;
    const status = req.query.status as string;
    const loanId = req.query.loanId as string;
    const customerId = req.query.customerId as string;

    const skip = (page - 1) * limit;

    const where: any = {
      tenantId: req.user?.tenantId
    };

    if (category) {
      where.category = category;
    }

    if (status) {
      where.status = status;
    }

    if (loanId) {
      where.loanId = loanId;
    }

    if (customerId) {
      where.customerId = customerId;
    }

    const [documents, total] = await Promise.all([
      prisma.document.findMany({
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
                }
              }
            }
          },
          customer: {
            select: {
              firstName: true,
              lastName: true,
            }
          },
          uploadedBy: {
            select: {
              firstName: true,
              lastName: true,
            }
          },
          comments: {
            include: {
              user: {
                select: {
                  firstName: true,
                  lastName: true,
                }
              }
            },
            orderBy: { createdAt: 'desc' }
          }
        },
        orderBy: { uploadedAt: 'desc' }
      }),
      prisma.document.count({ where })
    ]);

    res.json({
      documents,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Get documents error:', error);
    res.status(500).json({ error: 'Failed to fetch documents' });
  }
});

// Get single document
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const document = await prisma.document.findUnique({
      where: { id },
      include: {
        loan: {
          select: {
            id: true,
            loanNumber: true,
            customer: {
              select: {
                firstName: true,
                lastName: true,
              }
            }
          }
        },
        customer: {
          select: {
            firstName: true,
            lastName: true,
          }
        },
        uploadedBy: {
          select: {
            firstName: true,
            lastName: true,
            role: true,
          }
        },
        comments: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                role: true,
              }
            }
          },
          orderBy: { createdAt: 'desc' }
        }
      }
    });

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (document.tenantId !== req.user?.tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(document);

  } catch (error) {
    console.error('Get document error:', error);
    res.status(500).json({ error: 'Failed to fetch document' });
  }
});

// Upload document
router.post('/upload', upload.single('file'), [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('category').isIn(['APPLICATION', 'IDENTIFICATION', 'INCOME_VERIFICATION', 'BANK_STATEMENTS', 'ASSETS', 'INSURANCE', 'LEGAL', 'COMMUNICATION', 'OTHER']),
  body('loanId').optional().isString(),
  body('customerId').optional().isString(),
  body('isRequired').optional().isBoolean(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    const { category, loanId, customerId, isRequired = false } = req.body;

    // Validate that either loanId or customerId is provided
    if (!loanId && !customerId) {
      return res.status(400).json({ error: 'Either loanId or customerId must be provided' });
    }

    // Verify loan or customer exists and belongs to user's tenant
    if (loanId) {
      const loan = await prisma.loan.findUnique({
        where: { id: loanId }
      });

      if (!loan || loan.tenantId !== req.user?.tenantId) {
        return res.status(404).json({ error: 'Loan not found' });
      }
    }

    if (customerId) {
      const customer = await prisma.customer.findUnique({
        where: { id: customerId }
      });

      if (!customer || customer.tenantId !== req.user?.tenantId) {
        return res.status(404).json({ error: 'Customer not found' });
      }
    }

    const document = await prisma.document.create({
      data: {
        filename: req.file.filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        path: req.file.path,
        category,
        isRequired,
        loanId: loanId || null,
        customerId: customerId || null,
        uploadedById: req.user?.id!,
        tenantId: req.user?.tenantId!,
      },
      include: {
        uploadedBy: {
          select: {
            firstName: true,
            lastName: true,
          }
        }
      }
    });

    res.status(201).json(document);

  } catch (error) {
    console.error('Upload document error:', error);
    res.status(500).json({ error: 'Failed to upload document' });
  }
});

// Download document
router.get('/:id/download', async (req, res) => {
  try {
    const { id } = req.params;

    const document = await prisma.document.findUnique({
      where: { id }
    });

    if (!document) {
      return res.status(404).json({ error: 'Document not found' });
    }

    if (document.tenantId !== req.user?.tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (!fs.existsSync(document.path)) {
      return res.status(404).json({ error: 'File not found on server' });
    }

    res.setHeader('Content-Disposition', `attachment; filename="${document.originalName}"`);
    res.setHeader('Content-Type', document.mimeType);
    
    const fileStream = fs.createReadStream(document.path);
    fileStream.pipe(res);

  } catch (error) {
    console.error('Download document error:', error);
    res.status(500).json({ error: 'Failed to download document' });
  }
});

// Update document status
router.patch('/:id/status', [
  requireRole(['ADMIN', 'MANAGER', 'OFFICER']),
  body('status').isIn(['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED']),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { status } = req.body;

    const document = await prisma.document.findUnique({
      where: { id }
    });

    if (!document || document.tenantId !== req.user?.tenantId) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const updatedDocument = await prisma.document.update({
      where: { id },
      data: { status }
    });

    res.json(updatedDocument);

  } catch (error) {
    console.error('Update document status error:', error);
    res.status(500).json({ error: 'Failed to update document status' });
  }
});

// Add comment to document
router.post('/:id/comments', [
  body('comment').trim().notEmpty(),
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { id } = req.params;
    const { comment } = req.body;

    const document = await prisma.document.findUnique({
      where: { id }
    });

    if (!document || document.tenantId !== req.user?.tenantId) {
      return res.status(404).json({ error: 'Document not found' });
    }

    const documentComment = await prisma.documentComment.create({
      data: {
        comment,
        documentId: id,
        userId: req.user?.id!,
      },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            role: true,
          }
        }
      }
    });

    res.status(201).json(documentComment);

  } catch (error) {
    console.error('Add comment error:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

// Delete document
router.delete('/:id', [
  requireRole(['ADMIN', 'MANAGER'])
], async (req, res) => {
  try {
    const { id } = req.params;

    const document = await prisma.document.findUnique({
      where: { id }
    });

    if (!document || document.tenantId !== req.user?.tenantId) {
      return res.status(404).json({ error: 'Document not found' });
    }

    // Delete physical file
    if (fs.existsSync(document.path)) {
      fs.unlinkSync(document.path);
    }

    // Delete database record (cascade will handle comments)
    await prisma.document.delete({
      where: { id }
    });

    res.json({ message: 'Document deleted successfully' });

  } catch (error) {
    console.error('Delete document error:', error);
    res.status(500).json({ error: 'Failed to delete document' });
  }
});

// Get document analytics
router.get('/analytics/summary', [
  requireRole(['ADMIN', 'MANAGER', 'AUDITOR'])
], async (req, res) => {
  try {
    const tenantId = req.user?.tenantId!;

    const [
      totalDocuments,
      documentsByCategory,
      documentsByStatus,
      recentUploads,
      expiredDocuments
    ] = await Promise.all([
      prisma.document.count({
        where: { tenantId }
      }),

      prisma.document.groupBy({
        by: ['category'],
        where: { tenantId },
        _count: { id: true }
      }),

      prisma.document.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: { id: true }
      }),

      prisma.document.findMany({
        where: {
          tenantId,
          uploadedAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) // Last 7 days
          }
        },
        take: 10,
        orderBy: { uploadedAt: 'desc' },
        include: {
          uploadedBy: {
            select: {
              firstName: true,
              lastName: true,
            }
          }
        }
      }),

      prisma.document.count({
        where: {
          tenantId,
          status: 'EXPIRED'
        }
      })
    ]);

    const analytics = {
      totals: {
        documents: totalDocuments,
        expired: expiredDocuments,
      },
      categories: documentsByCategory.map(item => ({
        category: item.category,
        count: item._count.id
      })),
      status: documentsByStatus.map(item => ({
        status: item.status,
        count: item._count.id
      })),
      recentUploads
    };

    res.json(analytics);

  } catch (error) {
    console.error('Document analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch document analytics' });
  }
});

export default router;