import React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { TreasuryScreen } from '@/screens/TreasuryScreen';
import { apiClient } from '@/api/auth.api';

let activeQc: QueryClient | null = null;

function renderWithQuery(ui: React.ReactElement) {
  activeQc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={activeQc}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Phase 3B P2 TreasuryScreen', () => {
  let reqSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    reqSpy = jest.spyOn(apiClient, 'request').mockImplementation(async (path, opts) => {
      if (path.startsWith('/treasury/overview')) {
        return {
          todayKey: '2026-12-08',
          categories: [],
          parserRules: [],
          goals: [{ id: 'goal-1', name: 'Emergency Reserve', target: 500000, current: 100000, pct: 20 }],
          savingsPolicy: {
            defaultCurrency: 'NGN',
            maskedTelegramAmounts: true,
            neverSendToAi: false,
          },
          metrics: {
            period: {
              totalIncome: 300000,
              totalExpense: 75000,
              totalInvested: 50000,
              totalSaved: 50000,
              unallocated: 125000,
              budgetStatuses: [
                { category: 'Food and drink', limit: 60000, spent: 30000, pct: 50, status: 'on_track' },
              ],
              expenseCategories: [{ name: 'Food and drink', amount: 30000 }],
              ratioFlags: { setAsideExceedsIncome: false },
            },
          },
          liveAdvice: [{ id: 'adv-1', title: 'Healthy Surplus', body: 'Savings ratio sits on target.' }],
          reviewSummary: { totalFlagged: 1 },
        };
      }
      if (path.startsWith('/treasury/transactions?')) {
        return {
          transactions: [
            {
              id: 'tx-99',
              amount: 4500,
              currency: 'NGN',
              date: '2026-12-08',
              direction: 'expense',
              kind: 'expense',
              category: 'Food and drink',
              note: 'Jollof dinner',
            },
          ],
        };
      }
      if (path === '/treasury/transactions' && opts?.method === 'POST') {
        return { transaction: { id: 'tx-new' } };
      }
      if (path === '/treasury/reviews') {
        return { review: { title: 'Weekly Review', text: 'You stayed under budget.' } };
      }
      if (path === '/treasury/review-entries') {
        return { summary: { totalFlagged: 1 } };
      }
      return { ok: true };
    });
  });

  afterEach(() => {
    cleanup();
    activeQc?.clear();
    activeQc = null;
    reqSpy.mockRestore();
  });

  test('enforces biometric lock by default, then unlocks KPIs, Quick Log conflict override & delete', async () => {
    const { getByText, getByTestId, queryByText } = await renderWithQuery(<TreasuryScreen />);

    expect(getByText('Treasury Locked')).toBeTruthy();
    expect(queryByText('Smart Quick Log')).toBeNull();

    await fireEvent.press(getByTestId('treasury-unlock-btn'));
    await waitFor(() => expect(getByText('₦300,000')).toBeTruthy());

    await fireEvent.press(getByTestId('treasury-kind-expense'));
    await fireEvent.changeText(getByTestId('treasury-quick-input'), '+150000 salary');
    await waitFor(() => expect(getByTestId('treasury-override-conflict')).toBeTruthy());

    await fireEvent.press(getByTestId('treasury-override-conflict'));
    await fireEvent.press(getByTestId('treasury-save-tx-btn'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/treasury/transactions',
        expect.objectContaining({
          method: 'POST',
          idempotencyKey: expect.any(String),
        })
      )
    );

    await fireEvent.changeText(getByTestId('treasury-search-input'), 'Jollof');
    await waitFor(() => expect(getByText('Jollof dinner')).toBeTruthy());

    await fireEvent.press(getByTestId('treasury-del-tx-99'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/treasury/transactions/tx-99', { method: 'DELETE' })
    );
  });

  test('supports Budgets & Goals, Insight weekly review, and Mask Mode privacy toggle', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<TreasuryScreen />);

    await fireEvent.press(getByTestId('treasury-unlock-btn'));
    await waitFor(() => expect(getByText('₦300,000')).toBeTruthy());

    await fireEvent.press(getByTestId('treasury-tab-budgets'));
    await waitFor(() => expect(getByText('Emergency Reserve')).toBeTruthy());

    await fireEvent.changeText(getByTestId('treasury-budget-limit-input'), '80000');
    await fireEvent.press(getByTestId('treasury-save-budget-btn'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/treasury/budgets',
        expect.objectContaining({
          method: 'PUT',
          body: expect.objectContaining({ limit: 80000 }),
        })
      )
    );

    await fireEvent.changeText(getByTestId('goal-contrib-input-goal-1'), '25000');
    await fireEvent.press(getByTestId('goal-contrib-btn-goal-1'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/treasury/goals/goal-1/contributions',
        expect.objectContaining({
          method: 'POST',
          idempotencyKey: expect.any(String),
        })
      )
    );

    await fireEvent.press(getByTestId('treasury-tab-insight'));
    await waitFor(() => expect(getByText('Healthy Surplus')).toBeTruthy());
    await fireEvent.press(getByTestId('treasury-generate-review-btn'));
    await waitFor(() => expect(getByText('You stayed under budget.')).toBeTruthy());

    await fireEvent.press(getByTestId('treasury-tab-privacy'));
    await waitFor(() => expect(getByText('Treasury Privacy Rules')).toBeTruthy());
    await fireEvent(getByTestId('treasury-mask-policy-switch'), 'valueChange', false);
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/treasury/policy', {
        method: 'PUT',
        body: { maskedTelegramAmounts: false },
      })
    );
  });
});
