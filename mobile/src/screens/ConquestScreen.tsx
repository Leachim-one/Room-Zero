import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { sanitizeMotivationTypography } from '@room-zero/shared';
import {
  fetchConquestOverview,
  logConquestDaily,
  toggleConquestStep,
} from '@/api/p4Modules.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { makeIdempotencyKey } from '@/state/offlineQueueStore';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';

export function ConquestScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [hoursInput, setHoursInput] = useState('1');
  const [messagesInput, setMessagesInput] = useState('3');
  const [feedback, setFeedback] = useState<string | null>(null);

  const overviewQuery = useQuery({
    queryKey: ['conquest', 'overview'],
    queryFn: fetchConquestOverview,
  });

  const activeTrack =
    overviewQuery.data?.activeTrack ||
    overviewQuery.data?.tracks?.find(
      (t) => String(t._id || t.id) === String(overviewQuery.data?.activeExclusiveTrackId)
    ) ||
    overviewQuery.data?.tracks?.[0];

  const steps =
    overviewQuery.data?.steps ||
    activeTrack?.steps ||
    overviewQuery.data?.todayPanel?.stepsDueToday ||
    [];

  const stepMutation = useMutation({
    mutationFn: ({ stepId, done }: { stepId: string; done: boolean }) =>
      toggleConquestStep(stepId, done),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['conquest', 'overview'] });
    },
  });

  const dailyLogMutation = useMutation({
    mutationFn: () => {
      const hours = Number(hoursInput) || 0;
      const incrementMessages = Number(messagesInput) || 0;
      return logConquestDaily(
        {
          track_id: activeTrack ? String(activeTrack._id || activeTrack.id || '') : undefined,
          hours,
          incrementMessages,
        },
        makeIdempotencyKey('conquest_log')
      );
    },
    onSuccess: () => {
      setFeedback('Venture daily effort logged.');
      void queryClient.invalidateQueries({ queryKey: ['conquest', 'overview'] });
    },
  });

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label="Conquest Ventures" tone="accent" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>
          {sanitizeMotivationTypography(activeTrack?.name || activeTrack?.title || 'Venture Track')}
        </Text>
      </View>

      {feedback ? (
        <Card elevated>
          <Text style={[styles.statusText, { color: tokens.accentText }]}>{feedback}</Text>
        </Card>
      ) : null}

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Action Steps</Text>
        {steps.length === 0 ? (
          <Text style={[styles.caption, { color: tokens.textMuted }]}>No steps pending right now.</Text>
        ) : (
          steps.slice(0, 12).map((step, idx) => {
            const sid = String(step._id || step.id || idx);
            const done = Boolean(step.done || step.done_at);
            return (
              <Pressable
                key={sid}
                testID={`conquest-step-${sid}`}
                onPress={() => stepMutation.mutate({ stepId: sid, done: !done })}
                style={[
                  styles.stepRow,
                  {
                    backgroundColor: done ? tokens.successTint : tokens.bgInset,
                    borderColor: done ? tokens.successBorder : tokens.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.stepText, { color: tokens.textPrimary }]}>
                  {sanitizeMotivationTypography(step.title)}
                </Text>
                <Badge label={done ? 'Done' : 'Open'} tone={done ? 'success' : 'neutral'} />
              </Pressable>
            );
          })
        )}
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Quick Daily Log</Text>
        <View style={styles.rowGap}>
          <View style={styles.flexOne}>
            <Input
              label="Focus Hours"
              value={hoursInput}
              onChangeText={setHoursInput}
              keyboardType="numeric"
            />
          </View>
          <View style={styles.flexOne}>
            <Input
              label="Outreach Sent"
              value={messagesInput}
              onChangeText={setMessagesInput}
              keyboardType="numeric"
            />
          </View>
        </View>
        <Button
          testID="conquest-log-btn"
          label="Save Daily Venture Log"
          loading={dailyLogMutation.isPending}
          onPress={() => dailyLogMutation.mutate()}
        />
      </Card>

      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  caption: { fontSize: TYPOGRAPHY.caption },
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  rowGap: { flexDirection: 'row', gap: SPACING[2] },
  flexOne: { flex: 1 },
  stepRow: {
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING[3],
    paddingVertical: SPACING[2],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[2],
  },
  stepText: { flex: 1, fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
});
