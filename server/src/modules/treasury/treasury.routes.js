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
  TRANSACTION_KINDS,
  TRANSACTION_FOR_WHOM,
  TRANSACTION_RECIPIENTS,
  TRANSACTION_REASON_TAGS,
  TREASURY_CURRENCIES,
} from './TreasuryTransaction.model.js';
import { GOAL_KINDS } from './TreasuryGoal.model.js';
import { TreasuryBudget } from './TreasuryBudget.model.js';
import { TreasuryGoal } from './TreasuryGoal.model.js';
import { TreasuryCategory } from './TreasuryCategory.model.js';
import { TreasuryAdviceLog } from './TreasuryAdviceLog.model.js';
import { TreasuryParserRule } from './TreasuryParserRule.model.js';
import {
  getTreasuryOverview,
  getUserTreasuryTaxonomy,
  createTreasuryTransaction,
  updateTreasuryTransaction,
  bulkUpdateTreasuryTransactions,
  deleteTreasuryTransaction,
  listTreasuryTransactionsFiltered,
  listTreasuryTransactions,
  parseAndOptionallySaveAlert,
  parseUserTreasuryText,
  upsertParserRuleForUser,
  upsertTreasuryCategory,
  upsertTreasuryBudget,
  createTreasuryGoal,
  updateTreasuryGoal,
  addGoalContribution,
  updateTreasuryPolicy,
  generateAndStoreReview,
  exportAllTreasuryData,
  serializeTransactionsToCsv,
  deleteAllTreasuryDataForUser,
  resetTreasuryTestData,
  getReviewEntries,
  applyReviewFixes,
  getCalendarDailySpending,
  importTreasuryTransactionsCsv,
} from './treasury.service.js';
import { handleTreasuryTelegramCommand } from './treasuryTelegram.service.js';

const router = Router();

const treasuryWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.NODE_ENV === 'production' ? 90 : 5000,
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
    type: z.enum(TRANSACTION_KINDS).optional(),
    kind: z.enum(TRANSACTION_KINDS).optional(),
    category: z.string().trim().max(80).optional(),
    subcategory: z.string().trim().max(80).optional().default(''),
    forWhom: z.enum(TRANSACTION_FOR_WHOM).optional(),
    recipient: z.enum(TRANSACTION_RECIPIENTS).optional(),
    reasonTag: z.enum(TRANSACTION_REASON_TAGS).optional().default('planned'),
    merchant: z.string().trim().max(140).optional().default(''),
    note: z.string().trim().max(600).optional().default(''),
    accountId: z.string().nullable().optional(),
    matchedRuleId: z.string().nullable().optional(),
    idempotencyKey: z.string().trim().max(128).optional(),
    learnMapping: z.boolean().optional().default(false),
    learnKeyword: z.string().trim().max(80).optional(),
  }),
});

const updateTxSchema = z.object({
  body: z.object({
    amount: z.number().positive().max(1000000000).optional(),
    currency: z.enum(TREASURY_CURRENCIES).optional(),
    date: dateKeySchema.optional(),
    direction: z.enum(TRANSACTION_DIRECTIONS).optional(),
    type: z.enum(TRANSACTION_KINDS).optional(),
    kind: z.enum(TRANSACTION_KINDS).optional(),
    category: z.string().trim().max(80).optional(),
    subcategory: z.string().trim().max(80).optional(),
    forWhom: z.enum(TRANSACTION_FOR_WHOM).optional(),
    recipient: z.enum(TRANSACTION_RECIPIENTS).optional(),
    reasonTag: z.enum(TRANSACTION_REASON_TAGS).optional(),
    merchant: z.string().trim().max(140).optional(),
    note: z.string().trim().max(600).optional(),
    needsClarification: z.boolean().optional(),
    editReason: z.string().trim().max(120).optional(),
    learnMapping: z.boolean().optional(),
    learnKeyword: z.string().trim().max(80).optional(),
  }),
});

router.use(requireAuth);
router.use(requireModule('treasury'));

router.get(
  '/taxonomy',
  asyncHandler(async (req, res) => {
    const taxonomy = await getUserTreasuryTaxonomy(req.user._id);
    res.status(200).json({ success: true, data: { taxonomy } });
  })
);

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const period = ['today', 'week', 'month', 'all'].includes(req.query.period)
      ? req.query.period
      : 'month';
    const data = await getTreasuryOverview(req.user._id, {
      period,
      category: typeof req.query.category === 'string' ? req.query.category : 'all',
      recipient: typeof req.query.recipient === 'string' ? req.query.recipient : 'all',
      direction: typeof req.query.direction === 'string' ? req.query.direction : 'all',
      kind: typeof req.query.kind === 'string' ? req.query.kind : 'all',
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
    const result = await listTreasuryTransactionsFiltered(req.user._id, {
      q: typeof req.query.q === 'string' ? req.query.q : '',
      from: typeof req.query.from === 'string' ? req.query.from : null,
      to: typeof req.query.to === 'string' ? req.query.to : null,
      categories: typeof req.query.categories === 'string' ? req.query.categories : null,
      category: typeof req.query.category === 'string' ? req.query.category : null,
      kinds: typeof req.query.kinds === 'string' ? req.query.kinds : null,
      kind: typeof req.query.kind === 'string' ? req.query.kind : null,
      recipient: typeof req.query.recipient === 'string' ? req.query.recipient : null,
      direction: typeof req.query.direction === 'string' ? req.query.direction : null,
      minAmount: req.query.minAmount,
      maxAmount: req.query.maxAmount,
      sort: typeof req.query.sort === 'string' ? req.query.sort : 'newest',
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json({ success: true, data: result });
  })
);

router.post(
  '/parse',
  validate(
    z.object({
      body: z.object({
        text: z.string().trim().min(1).max(1500),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const parsed = await parseUserTreasuryText(req.user._id, req.body.text, { source: 'manual' });
    res.status(200).json({ success: true, data: { parsed } });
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
  '/transactions/bulk',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        ids: z.array(z.string()).min(1).max(500),
        updates: z.object({
          type: z.enum(TRANSACTION_KINDS).optional(),
          kind: z.enum(TRANSACTION_KINDS).optional(),
          category: z.string().trim().max(80).optional(),
          forWhom: z.enum(TRANSACTION_FOR_WHOM).optional(),
          recipient: z.enum(TRANSACTION_RECIPIENTS).optional(),
        }),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const result = await bulkUpdateTreasuryTransactions(req.user._id, req.body);
    res.status(200).json({ success: true, data: result });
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

// Categories CRUD (add, rename, archive, icon, color)
router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const categories = await TreasuryCategory.find({ userId: req.user._id })
      .sort({ sortOrder: 1, name: 1 })
      .lean();
    res.status(200).json({ success: true, data: { categories } });
  })
);

router.post(
  '/categories',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        name: z.string().trim().min(1).max(80),
        defaultKind: z.enum(TRANSACTION_KINDS).optional().default('expense'),
        icon: z.string().trim().max(40).optional(),
        color: z.string().trim().max(32).optional(),
        defaultRecipient: z.enum(TRANSACTION_RECIPIENTS).optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const category = await upsertTreasuryCategory(req.user._id, req.body);
    res.status(201).json({ success: true, data: { category } });
  })
);

router.patch(
  '/categories/:id',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        name: z.string().trim().min(1).max(80).optional(),
        defaultKind: z.enum(TRANSACTION_KINDS).optional(),
        icon: z.string().trim().max(40).optional(),
        color: z.string().trim().max(32).optional(),
        archived: z.boolean().optional(),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const category = await upsertTreasuryCategory(req.user._id, req.body, req.params.id);
    res.status(200).json({ success: true, data: { category } });
  })
);

// Learned parser rules CRUD (editable & deletable in Settings / Budgets tab)
router.get(
  '/parser-rules',
  asyncHandler(async (req, res) => {
    const rules = await TreasuryParserRule.find({ userId: req.user._id })
      .sort({ hitCount: -1, updatedAt: -1 })
      .lean();
    res.status(200).json({
      success: true,
      data: {
        rules: rules.map((r) => ({
          id: String(r._id),
          keyword: r.keyword,
          normalizedKeyword: r.normalizedKeyword,
          kind: r.kind,
          category: r.category,
          forWhom: r.forWhom || '',
          hitCount: r.hitCount,
          lastUsedAt: r.lastUsedAt || r.updatedAt,
        })),
      },
    });
  })
);

router.post(
  '/parser-rules',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        keyword: z.string().trim().min(2).max(80),
        kind: z.enum(TRANSACTION_KINDS),
        category: z.string().trim().max(80).optional().default(''),
        forWhom: z.enum(TRANSACTION_FOR_WHOM).optional().default(''),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const rule = await upsertParserRuleForUser(req.user._id, req.body);
    res.status(201).json({ success: true, data: { rule } });
  })
);

router.patch(
  '/parser-rules/:id',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        keyword: z.string().trim().min(2).max(80),
        kind: z.enum(TRANSACTION_KINDS),
        category: z.string().trim().max(80).optional().default(''),
        forWhom: z.enum(TRANSACTION_FOR_WHOM).optional().default(''),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const rule = await upsertParserRuleForUser(req.user._id, {
      ...req.body,
      ruleId: req.params.id,
    });
    res.status(200).json({ success: true, data: { rule } });
  })
);

router.delete(
  '/parser-rules/:id',
  treasuryWriteLimiter,
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(String(req.params.id))) {
      throw ApiError.badRequest('Invalid rule ID.');
    }
    await TreasuryParserRule.deleteOne({ _id: req.params.id, userId: req.user._id });
    res.status(200).json({ success: true, data: { deletedId: req.params.id } });
  })
);

// Review suspicious / re-typed / legacy entries & approve fixes
router.get(
  '/review-entries',
  asyncHandler(async (req, res) => {
    const data = await getReviewEntries(req.user._id);
    res.status(200).json({ success: true, data });
  })
);

router.post(
  '/review-entries/apply',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        transactionFixes: z
          .array(
            z.object({
              id: z.string(),
              type: z.enum(TRANSACTION_KINDS).optional(),
              kind: z.enum(TRANSACTION_KINDS).optional(),
              category: z.string().trim().max(80).optional(),
              forWhom: z.enum(TRANSACTION_FOR_WHOM).optional(),
              learnMapping: z.boolean().optional(),
            })
          )
          .optional()
          .default([]),
        ruleFixes: z
          .array(
            z.object({
              id: z.string(),
              delete: z.boolean().optional(),
              keyword: z.string().trim().max(80).optional(),
              type: z.enum(TRANSACTION_KINDS).optional(),
              kind: z.enum(TRANSACTION_KINDS).optional(),
              category: z.string().trim().max(80).optional(),
              forWhom: z.enum(TRANSACTION_FOR_WHOM).optional(),
            })
          )
          .optional()
          .default([]),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const data = await applyReviewFixes(req.user._id, req.body);
    res.status(200).json({ success: true, data });
  })
);

router.post(
  '/reset-test-data',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        confirmation: z.literal('RESET'),
        seedFixture: z.enum(['empty', 'clean']).optional().default('empty'),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const data = await resetTreasuryTestData(req.user._id, req.body);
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

// Savings & Family Goals (+ Contributions)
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

router.post(
  '/goals/:id/contributions',
  treasuryWriteLimiter,
  validate(
    z.object({
      body: z.object({
        amount: z.number().positive().max(10000000000),
        date: dateKeySchema.optional(),
        note: z.string().trim().max(300).optional().default(''),
      }),
    })
  ),
  asyncHandler(async (req, res) => {
    const goal = await addGoalContribution(req.user._id, req.params.id, req.body);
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

// Policy & Privacy Settings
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

// Interactive in-app `/finance` chat tester
router.post(
  '/telegram/chat',
  treasuryWriteLimiter,
  validate(z.object({ body: z.object({ message: z.string().trim().min(1).max(1500) }) })),
  asyncHandler(async (req, res) => {
    const cleaned = req.body.message.replace(/^\/finance\b\s*/i, '').trim();
    const reply = await handleTreasuryTelegramCommand(req.user._id, cleaned, {
      source: 'in_app_web',
      fromUserId: req.user._id.toString(),
    });
    res.status(200).json({ success: true, data: reply });
  })
);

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
