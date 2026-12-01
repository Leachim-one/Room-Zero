import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.middleware.js';
import { validate } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { ApiError } from '../../utils/ApiError.js';
import { requireModule } from '../navigation/requireModule.middleware.js';
import {
  TRANSACTION_DIRECTIONS,
  TRANSACTION_RECIPIENTS,
  TRANSACTION_REASON_TAGS,
  TREASURY_CURRENCIES,
} from './TreasuryTransaction.model.js';
import { GOAL_KINDS } from './TreasuryGoal.model.js';
import { TreasuryBudget } from './TreasuryBudget.model.js';
import { TreasuryGoal } from './TreasuryGoal.model.js';
import { TreasuryAdviceLog } from './TreasuryAdviceLog.model.js';
import {
  getTreasuryOverview,
  createTreasuryTransaction,
  updateTreasuryTransaction,
  deleteTreasuryTransaction,
  listTreasuryTransactions,
  parseAndOptionallySaveAlert,
  upsertTreasuryBudget,
  createTreasuryGoal,
  updateTreasuryGoal,
  updateTreasuryPolicy,
  generateAndStoreReview,
  exportAllTreasuryData,
  serializeTransactionsToCsv,
  deleteAllTreasuryDataForUser,
  getCalendarDailySpending,
  importTreasuryTransactionsCsv,
} from './treasury.service.js';
import { handleTreasuryTelegramCommand } from './treasuryTelegram.service.js';

const router = Router();

const treasuryWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'production' ? 60 : 5000,
  keyGenerator: (req) => req.user?._id?.toString() || req.ip,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many Treasury updates. Please wait a moment.',
  },
});

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

const createTxSchema = z.object({
  body: z.object({
    amount: z.number().positive().max(1000000000),
    currency: z.enum(TREASURY_CURRENCIES).optional().default('NGN'),
    date: dateKeySchema.optional(),
    direction: z.enum(TRANSACTION_DIRECTIONS).optional().default('expense'),
    category: z.string().trim().min(1).max(80).optional(),
    subcategory: z.string().trim().max(80).optional().default(''),
    recipient: z.enum(TRANSACTION_RECIPIENTS).optional(),
    reasonTag: z.enum(TRANSACTION_REASON_TAGS).optional().default('planned'),
    merchant: z.string().trim().max(140).optional().default(''),
    note: z.string().trim().max(600).optional().default(''),
    accountId: z.string().nullable().optional(),
  }),
});

const updateTxSchema = z.object({
  body: z.object({
    amount: z.number().positive().max(1000000000).optional(),
    currency: z.enum(TREASURY_CURRENCIES).optional(),
    date: dateKeySchema.optional(),
    direction: z.enum(TRANSACTION_DIRECTIONS).optional(),
    category: z.string().trim().min(1).max(80).optional(),
    subcategory: z.string().trim().max(80).optional(),
    recipient: z.enum(TRANSACTION_RECIPIENTS).optional(),
    reasonTag: z.enum(TRANSACTION_REASON_TAGS).optional(),
    merchant: z.string().trim().max(140).optional(),
    note: z.string().trim().max(600).optional(),
    needsClarification: z.boolean().optional(),
  }),
});

router.use(requireAuth);
router.use(requireModule('treasury'));

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const period = ['week', 'month', 'all'].includes(req.query.period) ? req.query.period : 'month';
    const data = await getTreasuryOverview(req.user._id, {
      period,
      category: typeof req.query.category === 'string' ? req.query.category : 'all',
      recipient: typeof req.query.recipient === 'string' ? req.query.recipient : 'all',
      direction: typeof req.query.direction === 'string' ? req.query.direction : 'all',
    });
    res.status(200).json({ success: true, data });
  })
);

router.get(
  '/calendar-spending',
  asyncHandler(async (req, res) => {
    const from = typeof req.query.from === 'string' ? req.query.from : null;
    const to = typeof req.query.to === 'string' ? req.query.to : null;
    const data = await getCalendarDailySpending(req.user._id, { from, to });
    res.status(200).json({ success: true, data });
  })
);

router.get(
  '/transactions',
  asyncHandler(async (req, res) => {
    const transactions = await listTreasuryTransactions(req.user._id, {
      from: typeof req.query.from === 'string' ? req.query.from : null,
      to: typeof req.query.to === 'string' ? req.query.to : null,
      category: typeof req.query.category === 'string' ? req.query.category : null,
      recipient: typeof req.query.recipient === 'string' ? req.query.recipient : null,
      direction: typeof req.query.direction === 'string' ? req.query.direction : null,
    });
    res.status(200).json({ success: true, data: { transactions } });
  })
);

router.post(
  '/transactions',
  treasuryWriteLimiter,
  validate(createTxSchema),
  asyncHandler(async (req, res) => {
    const transaction = await createTreasuryTransaction(req.user._id, req.body);
    res.status(201).json({ success: true, data: { transaction } });
  })
);

router.patch(
  '/transactions/:id',
  treasuryWriteLimiter,
  validate(updateTxSchema),
  asyncHandler(async (req, res) => {
    const transaction = await updateTreasuryTransaction(req.user._id, req.params.id, req.body);
    res.status(200).json({ success: true, data: { transaction } });
  })
);

router.delete(
  '/transactions/:id',
  treasuryWriteLimiter,
  asyncHandler(async (req, res) => {
    const data = await deleteTreasuryTransaction(req.user._id, req.params.id);
    res.status(200).json({ success: true, data });
  })
);

// Parse pasted bank alert or natural shorthand (preview or save)
router.post(
  '/parse-alert',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        text: z.string().trim().min(3).max(2000),
        save: z.boolean().optional().default(false),
        date: dateKeySchema.optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const data = await parseAndOptionallySaveAlert(req.user._id, req.body);
    res.status(req.body.save ? 201 : 200).json({ success: true, data });
  })
);

// CSV Import & Export
router.post(
  '/import-csv',
  treasuryWriteLimiter,
  validate(z.object({ body: z.object({ csv: z.string().min(5).max(500000) }) })),
  asyncHandler(async (req, res) => {
    const data = await importTreasuryTransactionsCsv(req.user._id, req.body.csv);
    res.status(201).json({ success: true, data });
  })
);

router.get(
  '/export.csv',
  asyncHandler(async (req, res) => {
    const txs = await listTreasuryTransactions(req.user._id, { limit: 1000 });
    const csv = serializeTransactionsToCsv(txs);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="treasury-transactions.csv"');
    res.status(200).send(csv);
  })
);

router.get(
  '/export.json',
  asyncHandler(async (req, res) => {
    const data = await exportAllTreasuryData(req.user._id);
    res.setHeader('Content-Disposition', 'attachment; filename="treasury-export.json"');
    res.status(200).json({ success: true, data });
  })
);

// Budgets (including Envelope Mode & 24h wait rule toggles)
router.put(
  '/budgets',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        category: z.string().trim().min(1).max(80),
        period: z.enum(['weekly', 'monthly']).optional().default('monthly'),
        limit: z.number().min(0).max(1000000000),
        envelopeMode: z.boolean().optional().default(false),
        waitRule24h: z.boolean().optional().default(false),
        active: z.boolean().optional().default(true),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const budget = await upsertTreasuryBudget(req.user._id, req.body);
    res.status(200).json({ success: true, data: { budget } });
  })
);

router.delete(
  '/budgets/:id',
  treasuryWriteLimiter,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.id))) {
      throw ApiError.badRequest('Invalid budget ID.');
    }
    await TreasuryBudget.deleteOne({ _id: req.params.id, userId: req.user._id });
    res.status(200).json({ success: true, data: { deletedId: req.params.id } });
  })
);

// Savings & Family Goals
router.post(
  '/goals',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        name: z.string().trim().min(2).max(140),
        kind: z.enum(GOAL_KINDS).optional().default('savings'),
        target: z.number().positive().max(10000000000),
        current: z.number().min(0).max(10000000000).optional().default(0),
        savingsPctOfIncome: z.number().min(0).max(90).optional().default(0),
        targetDate: z.union([dateKeySchema, z.literal(''), z.null()]).optional(),
        note: z.string().trim().max(400).optional().default(''),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const goal = await createTreasuryGoal(req.user._id, req.body);
    res.status(201).json({ success: true, data: { goal } });
  })
);

router.patch(
  '/goals/:id',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        name: z.string().trim().min(2).max(140).optional(),
        kind: z.enum(GOAL_KINDS).optional(),
        target: z.number().positive().max(10000000000).optional(),
        current: z.number().min(0).max(10000000000).optional(),
        savingsPctOfIncome: z.number().min(0).max(90).optional(),
        targetDate: z.union([dateKeySchema, z.literal(''), z.null()]).optional(),
        note: z.string().trim().max(400).optional(),
        status: z.enum(['active', 'done']).optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const goal = await updateTreasuryGoal(req.user._id, req.params.id, req.body);
    res.status(200).json({ success: true, data: { goal } });
  })
);

router.delete(
  '/goals/:id',
  treasuryWriteLimiter,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.id))) {
      throw ApiError.badRequest('Invalid goal ID.');
    }
    await TreasuryGoal.deleteOne({ _id: req.params.id, userId: req.user._id });
    res.status(200).json({ success: true, data: { deletedId: req.params.id } });
  })
);

// Policy & Privacy Settings (Savings Policy + Masked Telegram Mode + Never Send to AI)
router.put(
  '/policy',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        savingsRatePct: z.number().min(0).max(90).optional(),
        investmentShareOfSavingsPct: z.number().min(0).max(100).optional(),
        goodDeedsShareOfSavingsPct: z.number().min(0).max(100).optional(),
        nightlySummaryTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        missingEntriesPromptTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
        maskedTelegramAmounts: z.boolean().optional(),
        neverSendToAi: z.boolean().optional(),
        defaultCurrency: z.enum(TREASURY_CURRENCIES).optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const policy = await updateTreasuryPolicy(req.user._id, req.body);
    res.status(200).json({ success: true, data: { policy } });
  })
);

// Generate & store Nightly Summary or Weekly Review
router.post(
  '/reviews',
  treasuryWriteLimiter,
  validate(z.object({ body: z.object({ kind: z.enum(['nightly_summary', 'weekly_review']) }) })),
  asyncHandler(async (req, res) => {
    const review = await generateAndStoreReview(req.user._id, req.body.kind);
    res.status(201).json({ success: true, data: { review } });
  })
);

router.patch(
  '/advice/:id/follow',
  treasuryWriteLimiter,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.id))) {
      throw ApiError.badRequest('Invalid advice ID.');
    }
    await TreasuryAdviceLog.updateOne(
      { _id: req.params.id, userId: req.user._id },
      { $set: { followedAt: new Date(), acknowledgedAt: new Date() } }
    );
    res.status(200).json({ success: true, data: { followed: true } });
  })
);

// Interactive in-app `/finance` chat tester (runs exact same Telegram handler locally, never hits external Telegram)
router.post(
  '/telegram/chat',
  treasuryWriteLimiter,
  validate(z.object({ body: z.object({ message: z.string().trim().min(1).max(1500) }) })),
  asyncHandler(async (req, res) => {
    const cleaned = req.body.message.replace(/^\/finance\b\s*/i, '').trim();
    const reply = await handleTreasuryTelegramCommand(req.user._id, cleaned);
    res.status(200).json({ success: true, data: reply });
  })
);

// Delete ALL Treasury finance data (requires exact confirmation: 'DELETE')
router.delete(
  '/all',
  treasuryWriteLimiter,
  validate(z.object({ body: z.object({ confirmation: z.literal('DELETE') }) })),
  asyncHandler(async (req, res) => {
    const data = await deleteAllTreasuryDataForUser(req.user._id);
    res.status(200).json({ success: true, data });
  })
);

export default router;
