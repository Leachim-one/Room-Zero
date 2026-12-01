import { TreasuryChatState } from './TreasuryChatState.model.js';
import { TreasuryCategory } from './TreasuryCategory.model.js';
import { TreasuryTransaction } from './TreasuryTransaction.model.js';
import {
  ensureUserTreasurySeeded,
  createTreasuryTransaction,
  updateTreasuryTransaction,
  getTreasuryOverview,
  getUserTodayKey,
} from './treasury.service.js';
import {
  parseFinanceEntryText,
  parseBankAlertText,
  matchCategoryFromReply,
} from './treasuryParser.js';
import { formatNaira } from './treasuryAdvice.service.js';
import { isModuleEnabledForUser } from '../navigation/moduleFlags.service.js';
import { env } from '../../config/env.js';

function displayMoney(amount, { masked = false, currency = 'NGN' } = {}) {
  if (masked) return currency === 'XOF' ? 'XOF •••' : '₦•••';
  const rounded = Math.round(Number(amount || 0));
  return currency === 'XOF'
    ? `XOF ${rounded.toLocaleString('en-US')}`
    : formatNaira(rounded);
}

/**
 * Checks optional TELEGRAM_ALLOWED_USER_IDS allowlist so ONLY Michael's Telegram user ID
 * can interact with Treasury /finance commands (silently ignores everyone else).
 */
export function isTelegramUserAllowedForTreasury(fromUserId) {
  const rawList = String(
    process.env.TELEGRAM_ALLOWED_USER_IDS ?? env.TELEGRAM_ALLOWED_USER_IDS ?? ''
  ).trim();
  if (!rawList) return true; // If unset, falls back to existing authorized chatId binding
  const allowed = new Set(
    rawList
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  if (allowed.size === 0) return true;
  return allowed.has(String(fromUserId ?? '').trim());
}

/**
 * Handles `/finance ...` messages and follow-up clarifications on Telegram.
 * 100% DB-grounded: every number quoted comes strictly from decrypted MongoDB transactions.
 */
export async function handleTreasuryTelegramCommand(
  userId,
  rawQuery = '',
  { fromUserId = null, now = new Date() } = {}
) {
  if (!isTelegramUserAllowedForTreasury(fromUserId)) {
    return { ignored: true, reason: 'user_not_allowlisted' };
  }

  const enabled = await isModuleEnabledForUser(userId, 'treasury');
  if (!enabled) {
    return {
      title: 'Treasury Paused',
      text: 'Treasury is currently turned off in Settings -> Modules. Switch it on whenever you want to log expenses.',
      deepLinkPath: '/settings',
    };
  }

  await ensureUserTreasurySeeded(userId);
  const [chatState, categories] = await Promise.all([
    TreasuryChatState.findOne({ userId }),
    TreasuryCategory.find({ userId }).sort({ sortOrder: 1 }).lean(),
  ]);

  const masked = Boolean(chatState?.maskedTelegramAmounts);
  const query = String(rawQuery || '').trim();
  const lower = query.toLowerCase();

  // Masked-amount privacy toggle (Telegram bot chats are not E2E encrypted)
  if (/^(mask|privacy)\s+(on|off)$/i.test(lower)) {
    const nextMask = lower.endsWith('on');
    await TreasuryChatState.updateOne({ userId }, { $set: { maskedTelegramAmounts: nextMask } });
    return {
      title: 'Telegram Privacy Updated',
      text: nextMask
        ? 'Masked-amount mode is now ON. Exact figures will be hidden in Telegram replies (open the web app to see full numbers). Note: standard Telegram bot chats are not end-to-end encrypted.'
        : 'Masked-amount mode is now OFF. Full Naira figures will show in your /finance replies.',
      deepLinkPath: '/treasury',
    };
  }

  // "none" / "nothing" reply to daily check-in
  if (/^(none|nothing|no\s+spend|0)$/i.test(lower)) {
    return {
      title: 'All Clear Today',
      text: 'Got it — zero spending logged for today. Nice quiet day for your savings.',
      deepLinkPath: '/treasury',
    };
  }

  // Help / empty /finance -> show today + month snapshot + examples
  if (!query || lower === 'help') {
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    const m = overview.metrics.month;
    const t = overview.metrics.today;
    return {
      title: 'Treasury Overview',
      text:
        `Today spent: ${displayMoney(t.totalExpense, { masked })}\n` +
        `This month: Spent ${displayMoney(m.totalExpense, { masked })} · Income ${displayMoney(m.totalIncome, { masked })} · Saved/Invested ${displayMoney(m.savingsAndInvestmentTotal, { masked })}\n\n` +
        `Quick examples:\n` +
        `• /finance bought data 2000\n` +
        `• /finance gf dinner 8500\n` +
        `• /finance how much did I spend on data this month?\n` +
        `• /finance advice  |  /finance summary  |  /finance mask on\n` +
        `• Or paste any bank alert after /finance`,
      deepLinkPath: '/treasury',
    };
  }

  // Pending category clarification reply (if asked within last 30 minutes)
  if (
    chatState?.pendingClarification?.transactionId &&
    chatState.pendingClarification.askedAt &&
    now.getTime() - new Date(chatState.pendingClarification.askedAt).getTime() < 30 * 60 * 1000
  ) {
    const matchedCat = matchCategoryFromReply(query, categories);
    if (matchedCat && !/\d{2,}/.test(query)) {
      const updated = await updateTreasuryTransaction(
        userId,
        chatState.pendingClarification.transactionId,
        {
          category: matchedCat.category,
          recipient: matchedCat.recipient,
          direction: matchedCat.direction,
          needsClarification: false,
        }
      );
      chatState.pendingClarification = { transactionId: null, askedAt: null, question: '' };
      await chatState.save();
      return {
        title: 'Category Updated',
        text: `Got it — moved ${displayMoney(updated.amount, { masked })} into ${updated.category}. Thanks!`,
        deepLinkPath: '/treasury',
        transaction: updated,
      };
    }
  }

  // Summary / Report request
  if (/^(summary|report|status|total|balance|week|month)\b/i.test(lower)) {
    const period = lower.includes('week') ? 'week' : 'month';
    const overview = await getTreasuryOverview(userId, { period, now });
    const met = period === 'week' ? overview.metrics.week : overview.metrics.month;
    const catLines = Object.entries(met.byCategory)
      .filter(([k]) => k !== 'Income')
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([cat, amt]) => `• ${cat}: ${displayMoney(amt, { masked })}`)
      .join('\n');

    return {
      title: period === 'week' ? 'Weekly Summary' : 'Monthly Summary',
      text:
        `Spent (${period}): ${displayMoney(met.totalExpense, { masked })}\n` +
        `Income (${period}): ${displayMoney(met.totalIncome, { masked })}\n` +
        `Saved/Invested: ${displayMoney(met.savingsAndInvestmentTotal, { masked })} (${met.savingsRatePct}%)\n` +
        (catLines ? `\nTop categories:\n${catLines}` : '\nNo expenses logged in this period yet.'),
      deepLinkPath: '/treasury',
    };
  }

  // Advice request (100% grounded in DB numbers)
  if (/^(advice|insight|tips|strategy)\b/i.test(lower)) {
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    const firstCard = overview.liveAdvice?.[0];
    const text = firstCard
      ? `${firstCard.title}\n\n${masked ? '(Masked mode ON — open Treasury in web app to see exact figures.)' : firstCard.body}\n\nNext step: ${firstCard.alternative}`
      : 'Log a few transactions first and I will give you plain-Naira insight based strictly on your real numbers.';
    return {
      title: 'Treasury Insight',
      text,
      deepLinkPath: '/treasury',
    };
  }

  // Question answering ("how much did I spend on data this month?" / "how much on girlfriend this week?")
  if (/^(how\s+much|what\s+did|where\s+did)/i.test(lower) || query.endsWith('?')) {
    const period = /\b(today)\b/i.test(lower)
      ? 'today'
      : /\b(week|7\s*days)\b/i.test(lower)
      ? 'week'
      : 'month';
    const overview = await getTreasuryOverview(userId, { period: 'month', now });
    const met =
      period === 'today'
        ? overview.metrics.today
        : period === 'week'
        ? overview.metrics.week
        : overview.metrics.month;

    // Match category or recipient mentioned in question
    const matchedCat = matchCategoryFromReply(query, categories);
    if (matchedCat && met.byCategory[matchedCat.category] !== undefined) {
      const val = met.byCategory[matchedCat.category];
      return {
        title: `${matchedCat.category} (${period})`,
        text: `You spent ${displayMoney(val, { masked })} on ${matchedCat.category} (${period}). Total spent across all categories (${period}): ${displayMoney(met.totalExpense, { masked })}.`,
        deepLinkPath: '/treasury',
      };
    }

    if (/\b(girlfriend|gf|partner)\b/i.test(lower)) {
      return {
        title: `Girlfriend (${period})`,
        text: `You spent ${displayMoney(met.byRecipient.girlfriend || 0, { masked })} on Girlfriend (${period}).`,
        deepLinkPath: '/treasury',
      };
    }
    if (/\b(family|dad|mom|responsibilit)/i.test(lower)) {
      return {
        title: `Responsibilities (${period})`,
        text: `You spent ${displayMoney(met.byRecipient.responsibilities || 0, { masked })} on Responsibilities (${period}).`,
        deepLinkPath: '/treasury',
      };
    }

    return {
      title: `Spending (${period})`,
      text: `Total spent (${period}): ${displayMoney(met.totalExpense, { masked })} across ${met.transactionCount} entries. Total income: ${displayMoney(met.totalIncome, { masked })}.`,
      deepLinkPath: '/treasury',
    };
  }

  // Otherwise parse as an expense / income / forwarded bank alert!
  const parsed = parseBankAlertText(query) || parseFinanceEntryText(query);
  if (!parsed) {
    return {
      title: 'Could Not Parse Entry',
      text: 'Include an amount to log (e.g. "/finance bought data 2000" or "/finance gf dinner 8500"), or ask "/finance how much did I spend on data this month?".',
      deepLinkPath: '/treasury',
    };
  }

  const todayKey = await getUserTodayKey(userId, now);
  const reasonTag =
    parsed.category === 'Girlfriend' || parsed.category === 'Others and gifts'
      ? 'generosity'
      : parsed.category === 'Responsibilities'
      ? 'responsibility'
      : parsed.category === 'Myself'
      ? 'craving'
      : 'planned';

  const saved = await createTreasuryTransaction(
    userId,
    {
      amount: parsed.amount,
      direction: parsed.direction,
      category: parsed.category,
      subcategory: parsed.subcategory,
      recipient: parsed.recipient,
      reasonTag,
      merchant: parsed.merchant,
      note: parsed.note,
      date: parsed.date || todayKey,
      source: parsed.source === 'parsed' ? 'parsed' : 'telegram',
      confidence: parsed.confidence,
      needsClarification: parsed.needsClarification,
    },
    { now }
  );

  // Build inline quick-category buttons for confirmation / easy correction
  const quickCats = [
    { label: 'Data', slug: 'data_airtime' },
    { label: 'Girlfriend', slug: 'girlfriend' },
    { label: 'Myself', slug: 'myself' },
    { label: 'Food', slug: 'food_transport' },
    { label: 'Family', slug: 'responsibilities' },
    { label: 'Savings', slug: 'savings' },
  ];
  const replyMarkup = {
    inline_keyboard: [
      quickCats.slice(0, 3).map((c) => ({
        text: c.label,
        callback_data: `fin:cat:${saved.id}:${c.slug}`,
      })),
      quickCats.slice(3, 6).map((c) => ({
        text: c.label,
        callback_data: `fin:cat:${saved.id}:${c.slug}`,
      })),
    ],
  };

  if (parsed.needsClarification) {
    const question = `Logged ${displayMoney(saved.amount, { masked })} — which category should I put this under? Tap a button below or reply with the category name.`;
    await TreasuryChatState.findOneAndUpdate(
      { userId },
      {
        $set: {
          pendingClarification: {
            transactionId: saved.id,
            askedAt: new Date(now),
            question,
          },
        },
      },
      { upsert: true }
    );

    return {
      title: 'Quick Category Check',
      text: question,
      deepLinkPath: '/treasury',
      replyMarkup,
      transaction: saved,
      needsClarification: true,
    };
  }

  const overview = await getTreasuryOverview(userId, { period: 'month', now });
  const catMonthTotal = overview.metrics.month.byCategory[saved.category] || saved.amount;
  const warmTone =
    saved.category === 'Girlfriend'
      ? 'Generosity logged — nice treating her.'
      : saved.category === 'Savings' || saved.category === 'Investment'
      ? 'Strong move — your future self will thank you.'
      : saved.direction === 'income'
      ? 'Nice inflow recorded.'
      : 'Logged cleanly.';

  return {
    title: saved.direction === 'income' ? 'Income Logged' : 'Expense Logged',
    text:
      `${warmTone}\n` +
      `${saved.direction === 'income' ? '+' : '-'}${displayMoney(saved.amount, { masked })} · ${saved.category}` +
      `${saved.subcategory ? ` (${saved.subcategory})` : ''}\n` +
      `${saved.category} this month: ${displayMoney(catMonthTotal, { masked })}. (Tap a button below if you want to switch category.)`,
    deepLinkPath: '/treasury',
    replyMarkup,
    transaction: saved,
    needsClarification: false,
  };
}

export async function handleTreasuryCategoryCallback(userId, txId, catSlug) {
  const cat = await TreasuryCategory.findOne({ userId, slug: catSlug }).lean();
  if (!cat) return { ok: false, message: 'Category not found.' };

  const updated = await updateTreasuryTransaction(userId, txId, {
    category: cat.name,
    recipient: cat.defaultRecipient || 'me',
    direction: cat.direction === 'income' ? 'income' : 'expense',
    needsClarification: false,
  });

  await TreasuryChatState.updateOne(
    { userId },
    { $set: { pendingClarification: { transactionId: null, askedAt: null, question: '' } } }
  );

  return { ok: true, transaction: updated, categoryName: cat.name };
}

export async function hasPendingTreasuryClarification(userId, nowMs = Date.now()) {
  const st = await TreasuryChatState.findOne({ userId }).select('pendingClarification').lean();
  if (!st?.pendingClarification?.transactionId || !st.pendingClarification.askedAt) return false;
  return nowMs - new Date(st.pendingClarification.askedAt).getTime() < 30 * 60 * 1000;
}
