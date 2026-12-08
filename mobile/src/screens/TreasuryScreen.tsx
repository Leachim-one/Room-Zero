import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_TIMEZONE,
  MASKED_AMOUNT_PLACEHOLDER,
  PARSER_KINDS,
  formatCurrencyAmount,
  parseEntry,
  sanitizeMotivationTypography,
  type TreasuryKind,
} from '@room-zero/shared';
import {
  contributeTreasuryGoal,
  createTreasuryGoal,
  createTreasuryTx,
  deleteTreasuryTx,
  fetchTreasuryOverview,
  fetchTreasuryReviewEntries,
  fetchTreasuryTransactions,
  generateTreasuryReview,
  updateTreasuryPolicy,
  upsertTreasuryBudget,
  type TreasuryPeriod,
} from '@/api/treasury.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { authenticateWithBiometrics } from '@/native/biometrics';
import { useSecurityStore } from '@/state/securityStore';
import { makeIdempotencyKey, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { todayLocalDateKey } from '@/utils/time';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';

type TreasuryTab = 'ledger' | 'budgets' | 'insight' | 'privacy';

const PERIOD_OPTIONS: TreasuryPeriod[] = ['today', 'week', 'month', 'all'];
const KIND_FILTERS: Array<'all' | TreasuryKind> = [
  'all',
  'expense',
  'income',
  'investment',
  'savings',
  'transfer',
];

export function TreasuryScreen() {
  const { tokens } = useTheme();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const enqueueOffline = useOfflineQueueStore((s) => s.enqueue);
  const treasuryLockEnabled = useSecurityStore((s) => s.treasuryBiometricLockEnabled);

  const [unlocked, setUnlocked] = useState(!treasuryLockEnabled);
  const [bioError, setBioError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TreasuryTab>('ledger');
  const [period, setPeriod] = useState<TreasuryPeriod>('month');
  const [hideFigures, setHideFigures] = useState(false);

  // Smart Quick Log state
  const [quickInput, setQuickInput] = useState('');
  const [selectedType, setSelectedType] = useState<TreasuryKind>('expense');
  const [userSelectedType, setUserSelectedType] = useState(false);
  const [overrideConflict, setOverrideConflict] = useState(false);
  const [learnMapping, setLearnMapping] = useState(false);
  const [quickStatus, setQuickStatus] = useState<string | null>(null);

  // Ledger filters
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | TreasuryKind>('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'amount_desc'>('newest');

  // Budgets & Goals forms
  const [budgetCategory, setBudgetCategory] = useState('Food and drink');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [contribAmountByGoal, setContribAmountByGoal] = useState<Record<string, string>>({});
  const [budgetsStatus, setBudgetsStatus] = useState<string | null>(null);
  const [reviewText, setReviewText] = useState<string | null>(null);

  const tz = user?.timezone || DEFAULT_TIMEZONE;
  const todayKey = todayLocalDateKey(tz);

  const overviewQuery = useQuery({
    queryKey: ['treasury', 'overview', period],
    queryFn: () => fetchTreasuryOverview(period),
    enabled: unlocked,
  });

  const txQuery = useQuery({
    queryKey: ['treasury', 'transactions', searchQuery, kindFilter, sortOrder],
    queryFn: () =>
      fetchTreasuryTransactions({
        q: searchQuery,
        kind: kindFilter,
        sort: sortOrder,
        limit: 40,
      }),
    enabled: unlocked && activeTab === 'ledger',
  });

  const reviewQuery = useQuery({
    queryKey: ['treasury', 'review-entries'],
    queryFn: fetchTreasuryReviewEntries,
    enabled: unlocked && activeTab === 'insight',
  });

  const handleUnlock = async () => {
    setBioError(null);
    const res = await authenticateWithBiometrics('Unlock Room Zero Treasury');
    if (res.success) {
      setUnlocked(true);
    } else {
      setBioError(res.error || 'Biometric authentication required.');
    }
  };

  const currency = overviewQuery.data?.savingsPolicy?.defaultCurrency || 'NGN';
  const fmtOrHide = (amount: number) =>
    hideFigures ? MASKED_AMOUNT_PLACEHOLDER : formatCurrencyAmount(amount || 0, { currency });

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseEntry(quickInput, {
      selectedType,
      userSelectedType,
      overrideConflict,
      learnedRules: overviewQuery.data?.parserRules || [],
      categories: overviewQuery.data?.categories || [],
      todayKey: overviewQuery.data?.todayKey || todayKey,
      timezone: tz,
    });
  }, [
    overrideConflict,
    overviewQuery.data?.categories,
    overviewQuery.data?.parserRules,
    overviewQuery.data?.todayKey,
    quickInput,
    selectedType,
    todayKey,
    tz,
    userSelectedType,
  ]);

  const invalidateTreasury = async () => {
    await queryClient.invalidateQueries({ queryKey: ['treasury'] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard', 'treasury-month'] });
  };

  const createTxMutation = useMutation({
    mutationFn: async () => {
      if (!parsedPreview || !parsedPreview.amount || parsedPreview.amount <= 0) {
        throw new Error('Include an amount, for example "lunch 3500".');
      }
      const payload = {
        amount: parsedPreview.amount,
        currency: parsedPreview.currency || currency,
        date: parsedPreview.date || overviewQuery.data?.todayKey || todayKey,
        direction: parsedPreview.direction,
        kind: parsedPreview.kind,
        category: parsedPreview.category || 'Food and drink',
        subcategory: parsedPreview.subcategory || '',
        forWhom: parsedPreview.forWhom || '',
        recipient: parsedPreview.recipient || 'me',
        note: parsedPreview.note || quickInput.trim(),
        learnMapping,
      };
      const idem = makeIdempotencyKey('tx_full');
      try {
        await createTreasuryTx(payload, idem);
        return { queued: false, amount: payload.amount, cur: payload.currency };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'POST',
            path: '/treasury/transactions',
            body: payload,
            label: `Treasury: ${quickInput.trim().slice(0, 32)}`,
            idempotencyKey: idem,
          });
          return { queued: true, amount: payload.amount, cur: payload.currency };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      setQuickInput('');
      setOverrideConflict(false);
      setQuickStatus(
        res.queued
          ? `Saved offline (${formatCurrencyAmount(res.amount, { currency: res.cur })}).`
          : `Saved ${formatCurrencyAmount(res.amount, { currency: res.cur })}.`
      );
      void invalidateTreasury();
    },
    onError: (err) => {
      setQuickStatus(err instanceof Error ? err.message : 'Could not save entry.');
    },
  });

  const deleteTxMutation = useMutation({
    mutationFn: (id: string) => deleteTreasuryTx(id),
    onSuccess: () => {
      void invalidateTreasury();
    },
  });

  const budgetMutation = useMutation({
    mutationFn: async () => {
      const num = Number(budgetLimit);
      if (!Number.isFinite(num) || num <= 0 || !budgetCategory.trim()) {
        throw new Error('Enter a valid category and positive budget limit.');
      }
      return upsertTreasuryBudget({
        category: budgetCategory.trim(),
        period: 'monthly',
        limit: num,
      });
    },
    onSuccess: () => {
      setBudgetLimit('');
      setBudgetsStatus('Monthly budget updated.');
      void invalidateTreasury();
    },
    onError: (err) => {
      setBudgetsStatus(err instanceof Error ? err.message : 'Could not update budget.');
    },
  });

  const goalMutation = useMutation({
    mutationFn: async () => {
      const targetNum = Number(goalTarget);
      if (!goalName.trim() || !Number.isFinite(targetNum) || targetNum <= 0) {
        throw new Error('Enter a goal name and positive target.');
      }
      return createTreasuryGoal(
        {
          name: goalName.trim(),
          kind: 'savings',
          target: targetNum,
        },
        makeIdempotencyKey('goal_create')
      );
    },
    onSuccess: () => {
      setGoalName('');
      setGoalTarget('');
      setBudgetsStatus('Savings goal created.');
      void invalidateTreasury();
    },
    onError: (err) => {
      setBudgetsStatus(err instanceof Error ? err.message : 'Could not create goal.');
    },
  });

  const contributeMutation = useMutation({
    mutationFn: async (goalId: string) => {
      const raw = contribAmountByGoal[goalId] || '';
      const amt = Number(raw);
      if (!Number.isFinite(amt) || amt <= 0) {
        throw new Error('Enter a positive contribution amount.');
      }
      return contributeTreasuryGoal(
        goalId,
        { amount: amt, date: todayKey, note: 'Mobile contribution' },
        makeIdempotencyKey(`goal_contrib_${goalId}`)
      );
    },
    onSuccess: (_res, goalId) => {
      setContribAmountByGoal((prev) => ({ ...prev, [goalId]: '' }));
      setBudgetsStatus('Goal contribution recorded.');
      void invalidateTreasury();
    },
    onError: (err) => {
      setBudgetsStatus(err instanceof Error ? err.message : 'Contribution failed.');
    },
  });

  const policyMutation = useMutation({
    mutationFn: updateTreasuryPolicy,
    onSuccess: () => {
      void invalidateTreasury();
    },
  });

  const reviewMutation = useMutation({
    mutationFn: () => generateTreasuryReview('weekly_review'),
    onSuccess: (res) => {
      setReviewText(sanitizeMotivationTypography(res.review?.text || res.review?.title || 'Weekly review ready.'));
    },
  });

  if (!unlocked) {
    return (
      <ScreenContainer>
        <View style={styles.header}>
          <Badge label="Biometric Gate Protected" tone="warning" />
          <Text style={[styles.title, { color: tokens.textPrimary }]}>Treasury Locked</Text>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            Treasury stays gated behind biometrics or device PIN by default.
          </Text>
        </View>
        <Card>
          {bioError ? <Text style={{ color: tokens.dangerText }}>{bioError}</Text> : null}
          <Button testID="treasury-unlock-btn" label="Unlock Treasury" onPress={() => void handleUnlock()} />
        </Card>
      </ScreenContainer>
    );
  }

  const m = overviewQuery.data?.metrics?.period || overviewQuery.data?.metrics?.month || {};
  const unallocated = m.unallocated ?? m.leftToUse ?? 0;
  const budgets = m.budgetStatuses || [];
  const goals = overviewQuery.data?.goals || [];
  const txs = txQuery.data?.transactions || [];
  const adviceCards = overviewQuery.data?.liveAdvice || [];
  const expenseCats = m.expenseCategories || [];
  const policy = overviewQuery.data?.savingsPolicy || {};

  return (
    <ScreenContainer>
      <RefreshControl
        refreshing={overviewQuery.isRefetching || txQuery.isRefetching}
        onRefresh={() => void invalidateTreasury()}
      />
      <OfflineBanner />

      <View style={styles.rowBetween}>
        <View style={styles.flexOne}>
          <Badge label={`Treasury | ${currency}`} tone="accent" />
          <Text style={[styles.title, { color: tokens.textPrimary }]}>Treasury</Text>
        </View>
        <View style={styles.rowGap}>
          <Button
            testID="treasury-hide-toggle"
            label={hideFigures ? 'Show' : 'Hide'}
            variant="secondary"
            onPress={() => setHideFigures((v) => !v)}
          />
          {treasuryLockEnabled ? (
            <Button
              testID="treasury-lock-btn"
              label="Lock"
              variant="ghost"
              onPress={() => setUnlocked(false)}
            />
          ) : null}
        </View>
      </View>

      {/* Period Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
        {PERIOD_OPTIONS.map((p) => {
          const selected = period === p;
          return (
            <Pressable
              key={p}
              onPress={() => setPeriod(p)}
              style={[
                styles.chip,
                {
                  backgroundColor: selected ? tokens.accent : tokens.bgSurface,
                  borderColor: selected ? tokens.accent : tokens.borderSubtle,
                },
              ]}
            >
              <Text style={{ color: selected ? tokens.accentInk : tokens.textPrimary, fontWeight: '600' }}>
                {p.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* KPI Summary Grid */}
      <View style={styles.kpiGrid}>
        <View style={[styles.kpiTile, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderSubtle }]}>
          <Text style={[styles.caption, { color: tokens.textMuted }]}>Earned</Text>
          <Text style={[styles.kpiVal, { color: tokens.successText }]}>{fmtOrHide(m.totalIncome || 0)}</Text>
        </View>
        <View style={[styles.kpiTile, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderSubtle }]}>
          <Text style={[styles.caption, { color: tokens.textMuted }]}>Spent</Text>
          <Text style={[styles.kpiVal, { color: tokens.textPrimary }]}>{fmtOrHide(m.totalExpense || 0)}</Text>
        </View>
        <View style={[styles.kpiTile, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderSubtle }]}>
          <Text style={[styles.caption, { color: tokens.textMuted }]}>Saved / Inv</Text>
          <Text style={[styles.kpiVal, { color: tokens.infoText }]}>
            {fmtOrHide((m.totalSaved || 0) + (m.totalInvested || 0))}
          </Text>
        </View>
        <View style={[styles.kpiTile, { backgroundColor: tokens.bgSurface, borderColor: tokens.borderSubtle }]}>
          <Text style={[styles.caption, { color: tokens.textMuted }]}>Unallocated</Text>
          <Text style={[styles.kpiVal, { color: tokens.accentText }]}>{fmtOrHide(unallocated)}</Text>
        </View>
      </View>

      {/* Sub Tabs */}
      <View style={styles.tabBar}>
        {(['ledger', 'budgets', 'insight', 'privacy'] as const).map((tab) => {
          const active = activeTab === tab;
          return (
            <Pressable
              key={tab}
              testID={`treasury-tab-${tab}`}
              onPress={() => setActiveTab(tab)}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? tokens.accentTint : tokens.bgSurface,
                  borderColor: active ? tokens.accent : tokens.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.tabText, { color: active ? tokens.accentText : tokens.textSecondary }]}>
                {tab.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab === 'ledger' ? (
        <View style={styles.stack}>
          {/* Smart Quick Log */}
          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Smart Quick Log</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {(PARSER_KINDS as readonly TreasuryKind[]).map((kind) => {
                const selected = userSelectedType && selectedType === kind;
                return (
                  <Pressable
                    key={kind}
                    testID={`treasury-kind-${kind}`}
                    onPress={() => {
                      setSelectedType(kind);
                      setUserSelectedType(true);
                      setOverrideConflict(false);
                    }}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? tokens.accentTint : tokens.bgInset,
                        borderColor: selected ? tokens.accent : tokens.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={{ color: selected ? tokens.accentText : tokens.textPrimary, fontWeight: '600', fontSize: 12 }}>
                      {kind.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Input
              testID="treasury-quick-input"
              label="Entry"
              value={quickInput}
              onChangeText={(txt) => {
                setQuickStatus(null);
                setOverrideConflict(false);
                setQuickInput(txt);
              }}
              placeholder="e.g. lunch 2500 or +150000 salary"
            />

            {parsedPreview ? (
              <View style={[styles.previewBox, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}>
                <Text style={[styles.caption, { color: tokens.textPrimary, fontWeight: '700' }]}>
                  Detected: {parsedPreview.kind.toUpperCase()} | {parsedPreview.category} |{' '}
                  {formatCurrencyAmount(parsedPreview.amount || 0, { currency: parsedPreview.currency })}
                </Text>
                {parsedPreview.conflict ? (
                  <View style={styles.stackTight}>
                    <Text style={[styles.caption, { color: tokens.warningText }]}>
                      {sanitizeMotivationTypography(parsedPreview.conflict.reason)}
                    </Text>
                    <Button
                      testID="treasury-override-conflict"
                      label={`Use Selected (${selectedType})`}
                      variant="secondary"
                      onPress={() => setOverrideConflict(true)}
                    />
                  </View>
                ) : null}
              </View>
            ) : null}

            <View style={styles.rowBetween}>
              <Text style={[styles.caption, { color: tokens.textSecondary }]}>Remember keyword mapping</Text>
              <Switch value={learnMapping} onValueChange={setLearnMapping} />
            </View>

            {quickStatus ? (
              <Text style={[styles.statusText, { color: tokens.accentText }]}>{quickStatus}</Text>
            ) : null}

            <Button
              testID="treasury-save-tx-btn"
              label="Save Entry"
              disabled={!quickInput.trim()}
              loading={createTxMutation.isPending}
              onPress={() => createTxMutation.mutate()}
            />
          </Card>

          {/* Search & Filters + Transactions List */}
          <Card>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Spending Log</Text>
              <Button
                label={sortOrder === 'newest' ? 'Sort: Newest' : 'Sort: Largest'}
                variant="ghost"
                onPress={() => setSortOrder((s) => (s === 'newest' ? 'amount_desc' : 'newest'))}
              />
            </View>

            <Input
              testID="treasury-search-input"
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search notes, merchant, or category"
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
              {KIND_FILTERS.map((kf) => {
                const selected = kindFilter === kf;
                return (
                  <Pressable
                    key={kf}
                    testID={`treasury-filter-${kf}`}
                    onPress={() => setKindFilter(kf)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? tokens.accent : tokens.bgInset,
                        borderColor: selected ? tokens.accent : tokens.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={{ color: selected ? tokens.accentInk : tokens.textPrimary, fontSize: 12, fontWeight: '600' }}>
                      {kf.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {txs.length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                No matching transactions found.
              </Text>
            ) : (
              txs.map((tx, idx) => {
                const txId = String(tx.id || tx._id || idx);
                return (
                  <View
                    key={txId}
                    style={[styles.txRow, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
                  >
                    <View style={styles.flexOne}>
                      <Text style={[styles.txTitle, { color: tokens.textPrimary }]}>
                        {tx.note || tx.category}
                      </Text>
                      <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                        {tx.kind.toUpperCase()} | {tx.category} | {tx.date}
                      </Text>
                    </View>
                    <View style={styles.txRight}>
                      <Text style={[styles.txAmount, { color: tokens.textPrimary }]}>
                        {hideFigures
                          ? MASKED_AMOUNT_PLACEHOLDER
                          : formatCurrencyAmount(tx.amount, { currency: tx.currency })}
                      </Text>
                      {tx.id || tx._id ? (
                        <Button
                          testID={`treasury-del-${txId}`}
                          label="Delete"
                          variant="ghost"
                          onPress={() => deleteTxMutation.mutate(txId)}
                        />
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </Card>
        </View>
      ) : null}

      {activeTab === 'budgets' ? (
        <View style={styles.stack}>
          {budgetsStatus ? (
            <Card elevated>
              <Text style={[styles.statusText, { color: tokens.accentText }]}>{budgetsStatus}</Text>
            </Card>
          ) : null}

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Monthly Budgets</Text>
            {budgets.map((b, idx) => (
              <View
                key={`${b.category}_${idx}`}
                style={[styles.previewBox, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.txTitle, { color: tokens.textPrimary }]}>{b.category}</Text>
                  <Badge
                    label={(b.status || 'on_track').replace('_', ' ').toUpperCase()}
                    tone={b.status === 'over_limit' ? 'danger' : b.status === 'near_limit' ? 'warning' : 'success'}
                  />
                </View>
                <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                  Spent {fmtOrHide(b.spent)} of {fmtOrHide(b.limit)} ({Math.round(b.pct || 0)}%)
                </Text>
              </View>
            ))}

            <Input label="Category" value={budgetCategory} onChangeText={setBudgetCategory} />
            <Input
              testID="treasury-budget-limit-input"
              label="Monthly Limit"
              value={budgetLimit}
              onChangeText={setBudgetLimit}
              keyboardType="numeric"
              placeholder="e.g. 50000"
            />
            <Button
              testID="treasury-save-budget-btn"
              label="Save Budget"
              loading={budgetMutation.isPending}
              onPress={() => budgetMutation.mutate()}
            />
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Family & Savings Goals</Text>
            {goals.map((g, idx) => {
              const gid = String(g.id || g._id || idx);
              return (
                <View
                  key={gid}
                  style={[styles.previewBox, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
                >
                  <Text style={[styles.txTitle, { color: tokens.textPrimary }]}>{g.name}</Text>
                  <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                    {fmtOrHide(g.current)} / {fmtOrHide(g.target)} ({Math.round(g.pct || 0)}%)
                  </Text>
                  {g.id || g._id ? (
                    <View style={styles.rowGap}>
                      <View style={styles.flexOne}>
                        <Input
                          testID={`goal-contrib-input-${gid}`}
                          value={contribAmountByGoal[gid] || ''}
                          onChangeText={(val) =>
                            setContribAmountByGoal((prev) => ({ ...prev, [gid]: val }))
                          }
                          keyboardType="numeric"
                          placeholder="Amount"
                        />
                      </View>
                      <Button
                        testID={`goal-contrib-btn-${gid}`}
                        label="Add"
                        onPress={() => contributeMutation.mutate(gid)}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}

            <Input label="New Goal Name" value={goalName} onChangeText={setGoalName} placeholder="e.g. Emergency Reserve" />
            <Input
              label="Target Amount"
              value={goalTarget}
              onChangeText={setGoalTarget}
              keyboardType="numeric"
              placeholder="e.g. 500000"
            />
            <Button
              label="Create Goal"
              variant="secondary"
              loading={goalMutation.isPending}
              onPress={() => goalMutation.mutate()}
            />
          </Card>
        </View>
      ) : null}

      {activeTab === 'insight' ? (
        <View style={styles.stack}>
          {m.ratioFlags?.setAsideExceedsIncome ? (
            <Card elevated>
              <Badge label="Unusual Set-Aside Ratio" tone="warning" />
              <Text style={[styles.caption, { color: tokens.warningText }]}>
                Savings plus investments exceed 100% of logged income. Review recent transfers in Ledger.
              </Text>
            </Card>
          ) : null}

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Grounded Financial Advice</Text>
            {adviceCards.length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                Keep logging entries to unlock grounded spending ratios.
              </Text>
            ) : (
              adviceCards.map((c, idx) => (
                <View
                  key={c.id || idx}
                  style={[styles.previewBox, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
                >
                  <Text style={[styles.txTitle, { color: tokens.textPrimary }]}>
                    {sanitizeMotivationTypography(c.title)}
                  </Text>
                  <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                    {sanitizeMotivationTypography(c.body || c.detail || '')}
                  </Text>
                </View>
              ))
            )}
            <Text style={[styles.caption, { color: tokens.textMuted }]}>
              Flagged items needing review: {reviewQuery.data?.summary?.totalFlagged ?? overviewQuery.data?.reviewSummary?.totalFlagged ?? 0}
            </Text>
            <Button
              testID="treasury-generate-review-btn"
              label="Generate Weekly Review"
              variant="secondary"
              loading={reviewMutation.isPending}
              onPress={() => reviewMutation.mutate()}
            />
            {reviewText ? (
              <Text style={[styles.caption, { color: tokens.textPrimary }]}>{reviewText}</Text>
            ) : null}
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Top Expense Categories</Text>
            {expenseCats.slice(0, 6).map((cat) => (
              <View key={cat.name} style={styles.rowBetween}>
                <Text style={[styles.caption, { color: tokens.textPrimary }]}>{cat.name}</Text>
                <Text style={[styles.caption, { color: tokens.textSecondary }]}>{fmtOrHide(cat.amount)}</Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {activeTab === 'privacy' ? (
        <Card>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Treasury Privacy Rules</Text>
          <View style={styles.rowBetween}>
            <View style={styles.flexOne}>
              <Text style={[styles.txTitle, { color: tokens.textPrimary }]}>
                Mask Amounts in Telegram & Push
              </Text>
              <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                Replaces currency figures with {MASKED_AMOUNT_PLACEHOLDER} on lock screens and chat alerts
              </Text>
            </View>
            <Switch
              testID="treasury-mask-policy-switch"
              value={Boolean(policy.maskedTelegramAmounts)}
              onValueChange={(val) => policyMutation.mutate({ maskedTelegramAmounts: val })}
            />
          </View>

          <View style={styles.rowBetween}>
            <View style={styles.flexOne}>
              <Text style={[styles.txTitle, { color: tokens.textPrimary }]}>Never Send Treasury to AI</Text>
              <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                Keep all analytics 100% deterministic locally on your backend
              </Text>
            </View>
            <Switch
              value={Boolean(policy.neverSendToAi)}
              onValueChange={(val) => policyMutation.mutate({ neverSendToAi: val })}
            />
          </View>

          <View style={styles.rowGap}>
            {(['NGN', 'XOF'] as const).map((cur) => (
              <Button
                key={cur}
                label={`Currency: ${cur}`}
                variant={currency === cur ? 'primary' : 'secondary'}
                onPress={() => policyMutation.mutate({ defaultCurrency: cur })}
                style={styles.flexOne}
              />
            ))}
          </View>
        </Card>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  stack: { gap: SPACING[4] },
  stackTight: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  subtitle: { fontSize: TYPOGRAPHY.secondary },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  caption: { fontSize: TYPOGRAPHY.caption },
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  flexOne: { flex: 1 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING[2] },
  rowGap: { flexDirection: 'row', gap: SPACING[2], alignItems: 'center' },
  chipsRow: { gap: SPACING[2], paddingVertical: SPACING[1] },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING[3],
    borderRadius: RADII.full,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING[2] },
  kpiTile: {
    width: '48%',
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[3],
    gap: 2,
  },
  kpiVal: { fontSize: TYPOGRAPHY.body, fontWeight: '700' },
  tabBar: { flexDirection: 'row', gap: SPACING[2] },
  tabBtn: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabText: { fontSize: TYPOGRAPHY.caption, fontWeight: '700' },
  previewBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[3],
    gap: SPACING[2],
  },
  txRow: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[2],
  },
  txTitle: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  txRight: { alignItems: 'flex-end' },
  txAmount: { fontSize: TYPOGRAPHY.secondary, fontWeight: '700' },
});
