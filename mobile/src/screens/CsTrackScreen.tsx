import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { formatDurationSec } from '@room-zero/shared';
import {
  fetchCsThreads,
  fetchCsTimer,
  fetchCurrentCurriculum,
  patchCurriculumProgress,
  pauseCsTimer,
  startCsTimer,
  stopCsTimer,
} from '@/api/csTrack.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { useTheme } from '@/hooks/useTheme';
import { useKeepAwakeGuard } from '@/hooks/useKeepAwakeGuard';
import { makeIdempotencyKey, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';

export function CsTrackScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const enqueueOffline = useOfflineQueueStore((s) => s.enqueue);

  const [localElapsed, setLocalElapsed] = useState(0);

  const curriculumQuery = useQuery({
    queryKey: ['cs', 'curriculum'],
    queryFn: fetchCurrentCurriculum,
  });

  const timerQuery = useQuery({
    queryKey: ['cs', 'timer'],
    queryFn: fetchCsTimer,
  });

  const threadsQuery = useQuery({
    queryKey: ['cs', 'threads'],
    queryFn: fetchCsThreads,
  });

  const timerStatus = timerQuery.data?.status || 'idle';
  const timerRunning = timerStatus === 'running';

  useKeepAwakeGuard(timerRunning, 'cs-focus-timer');

  useEffect(() => {
    const base = Number(timerQuery.data?.elapsedSec ?? timerQuery.data?.elapsedSeconds ?? 0);
    setLocalElapsed(base);
  }, [timerQuery.data?.elapsedSec, timerQuery.data?.elapsedSeconds]);

  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setLocalElapsed((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const timerActionMutation = useMutation({
    mutationFn: async (action: 'start' | 'pause' | 'resume' | 'stop') => {
      if (action === 'start') return startCsTimer({ targetMin: 45 });
      if (action === 'pause') return pauseCsTimer('pause');
      if (action === 'resume') return pauseCsTimer('resume');
      return stopCsTimer();
    },
    onSuccess: (next) => {
      queryClient.setQueryData(['cs', 'timer'], next);
    },
  });

  const topicMutation = useMutation({
    mutationFn: async ({
      topicId,
      levelId,
      completed,
    }: {
      topicId: string;
      levelId: string;
      completed: boolean;
    }) => {
      const idem = makeIdempotencyKey(`cs_topic_${topicId}`);
      try {
        return await patchCurriculumProgress(
          topicId,
          { completed, itemType: 'topic', levelId },
          idem
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'PATCH',
            path: `/curriculum/progress/${encodeURIComponent(topicId)}`,
            body: { completed, itemType: 'topic', levelId },
            label: `CS Topic: ${topicId}`,
            idempotencyKey: idem,
          });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cs', 'curriculum'] });
    },
  });

  const levels = curriculumQuery.data?.levels || [];
  const activeLevel = curriculumQuery.data?.currentLevel || levels[0];
  const topics = activeLevel?.topics || [];
  const threads = Array.isArray(threadsQuery.data)
    ? threadsQuery.data
    : threadsQuery.data?.threads || [];

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge
          label={timerRunning ? 'Screen Awake ON' : 'CS Track Ready'}
          tone={timerRunning ? 'success' : 'info'}
        />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>CS Track</Text>
      </View>

      {/* Authoritative Server Focus Timer */}
      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Focus Timer</Text>
          <Text testID="cs-timer-display" style={[styles.timerVal, { color: tokens.accentText }]}>
            {formatDurationSec(localElapsed)}
          </Text>
        </View>
        <View style={styles.rowGap}>
          {timerStatus === 'idle' ? (
            <Button
              testID="cs-timer-start-btn"
              label="Start Focus"
              onPress={() => timerActionMutation.mutate('start')}
              style={styles.flexOne}
            />
          ) : (
            <>
              <Button
                testID="cs-timer-pause-btn"
                label={timerRunning ? 'Pause' : 'Resume'}
                variant="secondary"
                onPress={() => timerActionMutation.mutate(timerRunning ? 'pause' : 'resume')}
                style={styles.flexOne}
              />
              <Button
                testID="cs-timer-stop-btn"
                label="Stop"
                variant="danger"
                onPress={() => timerActionMutation.mutate('stop')}
                style={styles.flexOne}
              />
            </>
          )}
        </View>
      </Card>

      {/* Curriculum Topics */}
      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
          {activeLevel?.title || 'Current Stage Topics'}
        </Text>
        {topics.length === 0 ? (
          <Text style={[styles.caption, { color: tokens.textMuted }]}>No topics loaded yet.</Text>
        ) : (
          topics.slice(0, 15).map((topic) => {
            const done = Boolean(topic.completed);
            return (
              <Pressable
                key={topic.id}
                testID={`cs-topic-${topic.id}`}
                onPress={() =>
                  topicMutation.mutate({
                    topicId: topic.id,
                    levelId: activeLevel?.id || '1',
                    completed: !done,
                  })
                }
                style={[
                  styles.topicRow,
                  {
                    backgroundColor: done ? tokens.successTint : tokens.bgInset,
                    borderColor: done ? tokens.successBorder : tokens.borderSubtle,
                  },
                ]}
              >
                <Text style={[styles.topicText, { color: tokens.textPrimary }]}>{topic.title}</Text>
                <Badge label={done ? 'Done' : 'Open'} tone={done ? 'success' : 'neutral'} />
              </Pressable>
            );
          })
        )}
      </Card>

      <Card elevated>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>CS Mentor Threads</Text>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          Active mentor conversations synced from backend: {threads.length}
        </Text>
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
  timerVal: { fontSize: TYPOGRAPHY.h2, fontWeight: '700' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowGap: { flexDirection: 'row', gap: SPACING[2] },
  flexOne: { flex: 1 },
  topicRow: {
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
  topicText: { flex: 1, fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
});
