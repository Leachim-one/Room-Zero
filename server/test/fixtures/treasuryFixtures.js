/**
 * Standalone Treasury Phase 1 Test Fixtures (completely isolated from live user data).
 *
 * 1) CLEAN_PHASE1_FIXTURE:
 *    Expected totals:
 *      Earned:      ₦1,250,000
 *      Spent:       ₦20,000
 *      Invested:    ₦599,000
 *      Saved:       ₦0
 *      Unallocated: ₦631,000
 *
 * 2) EDIT_REGRESSION_FIXTURE:
 *    Reproduces the exact edit-test regression figures:
 *      Earned:      ₦750,000
 *      Spent:       ₦10,000
 *      Invested:    ₦599,000
 *      Saved:       ₦510,000
 *      Unallocated: -₦369,000 (147.9% set aside)
 *    Plus polluted rule: "gf dinner 10000" -> (Girlfriend, savings),
 *    and inflow typed Income under legacy category "Food and transport".
 */

export const CLEAN_PHASE1_EXPECTED = Object.freeze({
  earned: 1250000,
  spent: 20000,
  invested: 599000,
  saved: 0,
  unallocated: 631000,
});

export const EDIT_REGRESSION_EXPECTED = Object.freeze({
  earned: 750000,
  spent: 10000,
  invested: 599000,
  saved: 510000,
  unallocated: -369000,
  setAsidePctOfIncome: 147.9,
});

function makeFixtureDateHelper(monthOrTodayKey = '2026-12') {
  const raw = String(monthOrTodayKey || '2026-12');
  const ym = raw.slice(0, 7);
  const hasDay = raw.length >= 10 && /^\d{4}-\d{2}-\d{2}/.test(raw);
  const parsedDay = hasDay ? Number(raw.slice(8, 10)) : 28;
  const maxDay = Number.isFinite(parsedDay) && parsedDay >= 1 ? Math.min(28, parsedDay) : 28;
  return (preferredDay) => {
    const day =
      maxDay < 7
        ? Math.max(1, maxDay - Math.max(0, 7 - preferredDay))
        : Math.min(preferredDay, maxDay);
    return `${ym}-${String(day).padStart(2, '0')}`;
  };
}

export function buildCleanPhase1Fixture(monthOrTodayKey = '2026-12') {
  const d = makeFixtureDateHelper(monthOrTodayKey);
  return {
    entries: [
      {
        date: d(2),
        kind: 'income',
        direction: 'income',
        amount: 500000,
        category: 'Salary',
        forWhom: '',
        note: 'income 500000',
        merchant: 'Payroll',
      },
      {
        date: d(3),
        kind: 'income',
        direction: 'income',
        amount: 500000,
        category: 'Freelance',
        forWhom: '',
        note: 'Meta Ads client retainer',
        merchant: 'Meta Ads Client',
      },
      {
        date: d(4),
        kind: 'income',
        direction: 'income',
        amount: 250000,
        category: 'Gain',
        forWhom: '',
        note: 'money gain',
        merchant: 'Returns',
      },
      {
        date: d(5),
        kind: 'expense',
        direction: 'expense',
        amount: 10000,
        category: 'Food and drink',
        forWhom: 'girlfriend',
        note: 'gf dinner',
        merchant: 'Restaurant',
      },
      {
        date: d(6),
        kind: 'expense',
        direction: 'expense',
        amount: 10000,
        category: 'Transport',
        forWhom: '',
        note: 'fuel and rides',
        merchant: 'Transport',
      },
      {
        date: d(7),
        kind: 'investment',
        direction: 'transfer',
        amount: 599000,
        category: 'Investments',
        forWhom: '',
        note: 'invested in MMF & T-bills',
        merchant: 'Investments',
      },
    ],
    rules: [],
    expected: CLEAN_PHASE1_EXPECTED,
  };
}

export function buildEditRegressionFixture(monthOrTodayKey = '2026-12') {
  const d = makeFixtureDateHelper(monthOrTodayKey);
  const retypeDate4 = d(4);
  const retypeDate5 = d(5);
  return {
    entries: [
      {
        key: 'client_retainer',
        date: d(2),
        kind: 'income',
        direction: 'income',
        amount: 500000,
        category: 'Freelance',
        forWhom: '',
        note: 'Meta Ads client retainer',
        merchant: 'Meta Ads Client',
        retyped: false,
      },
      {
        key: 'misclassified_food_transport_income',
        date: d(3),
        kind: 'income',
        direction: 'income',
        amount: 250000,
        category: 'Food and transport',
        forWhom: '',
        note: 'money gain',
        merchant: 'Returns',
        retyped: false,
      },
      {
        key: 'income_retyped_to_savings',
        date: retypeDate4,
        kind: 'savings',
        direction: 'transfer',
        amount: 500000,
        category: 'Savings',
        forWhom: '',
        note: 'income 500000',
        merchant: 'Income',
        retyped: true,
        editHistory: [
          {
            at: `${retypeDate4}T12:00:00.000Z`,
            changes: [{ field: 'type', from: 'income', to: 'savings' }],
            reason: 'Simulated manual re-type during edit test',
          },
        ],
      },
      {
        key: 'gf_dinner_retyped_to_savings',
        date: retypeDate5,
        kind: 'savings',
        direction: 'transfer',
        amount: 10000,
        category: 'Girlfriend',
        forWhom: 'girlfriend',
        note: 'gf dinner 10000',
        merchant: 'gf dinner 10000',
        retyped: true,
        editHistory: [
          {
            at: `${retypeDate5}T20:00:00.000Z`,
            changes: [{ field: 'type', from: 'expense', to: 'savings' }],
            reason: 'Simulated manual re-type during edit test',
          },
        ],
      },
      {
        key: 'valid_transport_expense',
        date: d(6),
        kind: 'expense',
        direction: 'expense',
        amount: 10000,
        category: 'Transport',
        forWhom: '',
        note: 'fuel and rides',
        merchant: 'Transport',
        retyped: false,
      },
      {
        key: 'valid_investment',
        date: d(7),
        kind: 'investment',
        direction: 'transfer',
        amount: 599000,
        category: 'Investments',
        forWhom: '',
        note: 'invested in MMF & T-bills',
        merchant: 'Investments',
        retyped: false,
      },
    ],
    rules: [
      {
        keyword: 'gf dinner 10000',
        normalizedKeyword: 'gf dinner 10000',
        kind: 'savings',
        category: 'Girlfriend',
        forWhom: '',
        hitCount: 3,
      },
    ],
    expectedBeforeReview: EDIT_REGRESSION_EXPECTED,
    expectedAfterReview: CLEAN_PHASE1_EXPECTED,
  };
}
