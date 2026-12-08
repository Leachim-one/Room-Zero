import React, { useMemo, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_TIMEZONE,
  formatCurrencyAmount,
  parseEntry,
  sanitizeMotivationTypography,
} from '@room-zero/shared';
import {
  closeCrucibleDay,
  createQuickTreasuryTransaction,
  fetchAppState,
  fetchCrucibleIndex,
  fetchTodaysWhy,
  fetchTreasuryMonthlySnapshot,
  sendMotivationTelegram,
  toggleDayChecklist,
  type ChecklistItemKey,
} from '@/api/dashboard.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { makeIdempotencyKey, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { todayLocalDateKey } from '@/utils/time';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';

const CHECKLIST_ITEMS: Array<{ key: ChecklistItemKey; label: string; subtitle: string }> = [
  { key: 'bodyweight', label: 'Body Forge Training', subtitle: 'Workout or active cardio session' },
  { key: 'chess', label: 'Chess Lab Discipline', subtitle: 'Tactics and game review' },
  { key: 'biology', label: 'Languages Practice', subtitle: 'Daily speaking and vocabulary' },
];

const MOTIVATE_DEBOUNCE_MS = 8000;

export function DashboardScreen() {
  const { tokens } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const enqueueOffline = useOfflineQueueStore((s) => s.enqueue);

  const tz = user?.timezone || DEFAULT_TIMEZONE;
  const todayKey = todayLocalDateKey(tz);

  const [whyIndex, setWhyIndex] = useState(0);
  const [whyStatus, setWhyStatus] = useState<string | null>(null);
  const [explainOpen, setExplainOpen] = useState(false);
  const [quickInput, setQuickInput] = useState('');
  const [quickFeedback, setQuickFeedback] = useState<string | null>(null);
  const [dayFeedback, setDayFeedback] = useState<string | null>(null);
  const lastMotivateAtRef = useRef(0);

  const stateQuery = useQuery({
    queryKey: ['dashboard', 'state'],
    queryFn: fetchAppState,
  });

  const crucibleQuery = useQuery({
    queryKey: ['dashboard', 'crucible'],
    queryFn: fetchCrucibleIndex,
  });

  const whyQuery = useQuery({
    queryKey: ['dashboard', 'why'],
    queryFn: fetchTodaysWhy,
  });

  const treasuryQuery = useQuery({
    queryKey: ['dashboard', 'treasury-month'],
    queryFn: fetchTreasuryMonthlySnapshot,
  });

  const refreshAll = async () => {
    await Promise.all([
      stateQuery.refetch(),
      crucibleQuery.refetch(),
      whyQuery.refetch(),
      treasuryQuery.refetch(),
    ]);
  };

  const checklistMutation = useMutation({
    mutationFn: async ({ item, completed }: { item: ChecklistItemKey; completed: boolean }) => {
      const idem = makeIdempotencyKey(`chk_${item}`);
      try {
        return await toggleDayChecklist(item, completed, idem);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'PATCH',
            path: '/day/checklist',
            body: { item, completed },
            label: `Checklist: ${item}`,
            idempotencyKey: idem,
          });
          return { queued: true };
        }
        throw err;
      }
    },
    onMutate: async ({ item, completed }) => {
      await queryClient.cancelQueries({ queryKey: ['dashboard', 'state'] });
      const prev = queryClient.getQueryData(['dashboard', 'state']);
      queryClient.setQueryData(['dashboard', 'state'], (old: Record<string, unknown> | undefined) => {
        if (!old || typeof old !== 'object') return old;
        const oldState = (old.state as Record<string, unknown>) || {};
        const oldLog = (oldState.todayLog as Record<string, unknown>) || {};
        const oldChecklist = (oldLog.checklist as Record<string, boolean>) || {};
        return {
          ...old,
          state: {
            ...oldState,
            todayLog: {
              ...oldLog,
              checklist: {
                ...oldChecklist,
                [item]: completed,
              },
            },
          },
        };
      });
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(['dashboard', 'state'], ctx.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'state'] });
    },
  });

  const closeDayMutation = useMutation({
    mutationFn: closeCrucibleDay,
    onSuccess: () => {
      setDayFeedback('Crucible day closed cleanly.');
      void refreshAll();
    },
    onError: (err) => {
      setDayFeedback(err instanceof Error ? err.message : 'Could not close day.');
    },
  });

  const treasuryQuickMutation = useMutation({
    mutationFn: async () => {
      const currency = treasuryQuery.data?.savingsPolicy?.defaultCurrency || 'NGN';
      const parsed = parseEntry(quickInput, {
        learnedRules: treasuryQuery.data?.parserRules || [],
        categories: treasuryQuery.data?.categories || [],
        todayKey: treasuryQuery.data?.todayKey || todayKey,
        timezone: tz,
      });
      if (!parsed.amount || parsed.amount <= 0) {
        throw new Error('Enter an amount first, such as "lunch 3000".');
      }
      const payload = {
        amount: parsed.amount,
        currency: parsed.currency || currency,
        date: parsed.date || todayKey,
        direction: parsed.direction,
        kind: parsed.kind,
        category: parsed.category || 'Food and drink',
        subcategory: parsed.subcategory || '',
        forWhom: parsed.forWhom || '',
        recipient: parsed.recipient || 'me',
        note: parsed.note || quickInput.trim(),
      };
      const idem = makeIdempotencyKey('tx_quick');
      try {
        await createQuickTreasuryTransaction(payload, idem);
        return { queued: false, amount: payload.amount, currency: payload.currency };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'POST',
            path: '/treasury/transactions',
            body: payload,
            label: `Quick Log: ${quickInput.trim().slice(0, 32)}`,
            idempotencyKey: idem,
          });
          return { queued: true, amount: payload.amount, currency: payload.currency };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      setQuickInput('');
      setQuickFeedback(
        res.queued
          ? `Saved offline (${formatCurrencyAmount(res.amount, { currency: res.currency })}).`
          : `Logged ${formatCurrencyAmount(res.amount, { currency: res.currency })}.`
      );
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'treasury-month'] });
    },
    onError: (err) => {
      setQuickFeedback(err instanceof Error ? err.message : 'Could not save entry.');
    },
  });

  const handleMotivateMe = async () => {
    const now = Date.now();
    const elapsed = now - lastMotivateAtRef.current;
    if (elapsed < MOTIVATE_DEBOUNCE_MS) {
      const waitSec = Math.ceil((MOTIVATE_DEBOUNCE_MS - elapsed) / 1000);
      setWhyStatus(`Wait ${waitSec}s before sending another Telegram message.`);
      return;
    }
    lastMotivateAtRef.current = now;
    setWhyStatus('Sending to Telegram...');
    try {
      await sendMotivationTelegram();
      setWhyStatus('Sent to Telegram.');
    } catch (err) {
      lastMotivateAtRef.current = 0;
      setWhyStatus(err instanceof Error ? err.message : 'Telegram delivery failed.');
    }
  };

  const appState = stateQuery.data?.state;
  const checklist = appState?.todayLog?.checklist || {};
  const csTopicsDone = appState?.todayLog?.topicsCompleted?.length || 0;
  const csQuota = appState?.todayLog?.csQuota || 2;
  const whys = whyQuery.data?.whys || [];
  const activeWhy = whys.length > 0 ? whys[whyIndex % whys.length] : null;
  const whyText = sanitizeMotivationTypography(
    activeWhy?.text || 'Build real skill every day so your discipline stays visible.'
  );

  const crucible = crucibleQuery.data || {
    score: 25,
    band: 'underloaded',
    bandLabel: 'Underloaded',
    advice: 'Log a focus block or training workout to calibrate today.',
    trend: { direction: 'steady', deltaPts: 0 },
  };

  const parsedPreview = useMemo(() => {
    if (!quickInput.trim()) return null;
    return parseEntry(quickInput, {
      learnedRules: treasuryQuery.data?.parserRules || [],
      categories: treasuryQuery.data?.categories || [],
      todayKey: treasuryQuery.data?.todayKey || todayKey,
      timezone: tz,
    });
  }, [quickInput, todayKey, treasuryQuery.data?.categories, treasuryQuery.data?.parserRules, treasuryQuery.data?.todayKey, tz]);

  const monthStats = treasuryQuery.data?.metrics?.month || {};
  const monthCurrency = treasuryQuery.data?.savingsPolicy?.defaultCurrency || 'NGN';
  const isRefreshing =
    stateQuery.isRefetching ||
    crucibleQuery.isRefetching ||
    whyQuery.isRefetching ||
    treasuryQuery.isRefetching;

  return (
    <ScreenContainer>
      <RefreshControl refreshing={isRefreshing} onRefresh={() => void refreshAll()} />
      <OfflineBanner />

      <View style={styles.header}>
        <Badge label={`Day ${appState?.currentDay || 1} | Streak ${appState?.streak || 0}d | ${todayKey} (${tz})`} tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>
          {user?.name ? `Room Zero, ${user.name}` : 'Room Zero Command'}
        </Text>
      </View>

      {/* Today's Why Widget */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Today's Why</Text>
          {activeWhy?.title ? (
            <Badge label={sanitizeMotivationTypography(activeWhy.title)} tone="accent" />
          ) : null}
        </View>
        <Text style={[styles.whyText, { color: tokens.textPrimary }]}>{whyText}</Text>
        {whyStatus ? (
          <Text style={[styles.statusNote, { color: tokens.textSecondary }]}>{whyStatus}</Text>
        ) : null}
        <View style={styles.rowGap}>
          <Button
            testID="why-next-button"
            label="Next Why"
            variant="secondary"
            onPress={() => setWhyIndex((i) => i + 1)}
            style={styles.flexOne}
          />
          <Button
            testID="why-telegram-button"
            label="Send to Telegram"
            onPress={() => void handleMotivateMe()}
            style={styles.flexOne}
          />
        </View>
      </Card>

      {/* Crucible Pressure Index */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Crucible Pressure</Text>
          <Badge
            label={`${crucible.score}/100 (${crucible.bandLabel})`}
            tone={crucible.band === 'overload' ? 'danger' : crucible.band === 'high' ? 'warning' : 'success'}
          />
        </View>
        <Text style={[styles.cardBody, { color: tokens.textSecondary }]}>
          {sanitizeMotivationTypography(crucible.advice)}
        </Text>
        <Text style={[styles.caption, { color: tokens.textMuted }]}>
          CS Quota: {csTopicsDone}/{csQuota} topics today | 7d delta:{' '}
          {(crucible.trend?.deltaPts || 0) >= 0 ? `+${crucible.trend?.deltaPts || 0}` : crucible.trend?.deltaPts}
        </Text>
        <Button
          testID="crucible-explain-button"
          label={explainOpen ? 'Hide Index Guide' : 'What is this?'}
          variant="ghost"
          onPress={() => setExplainOpen((v) => !v)}
        />
        {explainOpen ? (
          <Text style={[styles.caption, { color: tokens.textSecondary }]}>
            Balances CS focus, Body Forge intensity, and habit consistency so you push hard without silent burnout.
          </Text>
        ) : null}
      </Card>

      {/* Daily Habits Checklist */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Habit Disciplines</Text>
          <Text style={[styles.caption, { color: tokens.textMuted }]}>
            {appState?.todayLog?.closed ? 'Day Closed' : 'Active Day'}
          </Text>
        </View>

        {CHECKLIST_ITEMS.map((item) => {
          const checked = Boolean(checklist[item.key]);
          return (
            <Pressable
              key={item.key}
              testID={`checklist-item-${item.key}`}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              onPress={() => checklistMutation.mutate({ item: item.key, completed: !checked })}
              style={[
                styles.checkRow,
                {
                  backgroundColor: checked ? tokens.successTint : tokens.bgInset,
                  borderColor: checked ? tokens.successBorder : tokens.borderSubtle,
                },
              ]}
            >
              <View style={styles.checkCopy}>
                <Text style={[styles.checkLabel, { color: tokens.textPrimary }]}>{item.label}</Text>
                <Text style={[styles.caption, { color: tokens.textSecondary }]}>{item.subtitle}</Text>
              </View>
              <Badge label={checked ? 'Done' : 'Open'} tone={checked ? 'success' : 'neutral'} />
            </Pressable>
          );
        })}

        {dayFeedback ? (
          <Text style={[styles.statusNote, { color: tokens.textSecondary }]}>{dayFeedback}</Text>
        ) : null}
        <Button
          testID="close-day-button"
          label={appState?.todayLog?.closed ? 'Day Closed' : 'Close Crucible Day'}
          variant="secondary"
          disabled={Boolean(appState?.todayLog?.closed)}
          loading={closeDayMutation.isPending}
          onPress={() => closeDayMutation.mutate()}
        />
      </Card>

      {/* Treasury Snapshot & Quick Log */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Treasury Quick Log</Text>
          <Button
            label="Full View"
            variant="ghost"
            onPress={() => router.push('/(tabs)/treasury')}
          />
        </View>

        <View style={styles.statsGrid}>
          <View style={[styles.statTile, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>Earned</Text>
            <Text style={[styles.statVal, { color: tokens.successText }]}>
              {formatCurrencyAmount(monthStats.totalIncome || 0, { currency: monthCurrency })}
            </Text>
          </View>
          <View style={[styles.statTile, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>Spent</Text>
            <Text style={[styles.statVal, { color: tokens.textPrimary }]}>
              {formatCurrencyAmount(monthStats.totalExpense || 0, { currency: monthCurrency })}
            </Text>
          </View>
          <View style={[styles.statTile, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>Invested</Text>
            <Text style={[styles.statVal, { color: tokens.infoText }]}>
              {formatCurrencyAmount(monthStats.totalInvested || 0, { currency: monthCurrency })}
            </Text>
          </View>
        </View>

        <Input
          testID="dashboard-treasury-input"
          label="Quick Entry"
          value={quickInput}
          onChangeText={(txt) => {
            setQuickFeedback(null);
            setQuickInput(txt);
          }}
          placeholder="e.g. lunch 3000 or +150000 salary"
        />

        {parsedPreview ? (
          <Text style={[styles.previewText, { color: tokens.accentText }]}>
            Preview: {parsedPreview.kind.toUpperCase()} | {parsedPreview.category} |{' '}
            {formatCurrencyAmount(parsedPreview.amount || 0, { currency: parsedPreview.currency })}
          </Text>
        ) : null}

        {quickFeedback ? (
          <Text style={[styles.statusNote, { color: tokens.textSecondary }]}>{quickFeedback}</Text>
        ) : null}

        <Button
          testID="dashboard-treasury-submit"
          label="Log Transaction"
          disabled={!quickInput.trim()}
          loading={treasuryQuickMutation.isPending}
          onPress={() => treasuryQuickMutation.mutate()}
        />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  cardBody: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
  whyText: { fontSize: TYPOGRAPHY.body, lineHeight: 23, fontWeight: '500' },
  caption: { fontSize: TYPOGRAPHY.caption },
  statusNote: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING[2] },
  rowGap: { flexDirection: 'row', gap: SPACING[3] },
  flexOne: { flex: 1 },
  checkRow: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[3],
  },
  checkCopy: { flex: 1, gap: 2 },
  checkLabel: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  statsGrid: { flexDirection: 'row', gap: SPACING[2] },
  statTile: {
    flex: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[2],
    gap: 2,
  },
  statVal: { fontSize: TYPOGRAPHY.secondary, fontWeight: '700' },
  previewText: { fontSize: TYPOGRAPHY.caption, fontWeight: '700' },
});
