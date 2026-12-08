import React, { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDurationSec } from '@room-zero/shared';
import {
  fetchBodyForgeProgression,
  fetchBodyForgeSchedule,
  fetchBodyForgeStats,
  generateBodyForgeSession,
  submitBodyForgeSession,
  swapBodyForgeExercise,
  type GeneratedExercise,
  type MuscleGroup,
  type WorkoutSetEntry,
} from '@/api/bodyForge.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { useKeepAwakeGuard } from '@/hooks/useKeepAwakeGuard';
import { makeIdempotencyKey, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { CardioMapScreen } from './CardioMapScreen';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';

const MUSCLE_GROUPS: MuscleGroup[] = ['chest', 'back', 'legs', 'shoulders', 'arms', 'core'];
const RPE_OPTIONS = [6, 7, 8, 9, 10];

export function BodyForgeScreen() {
  const { tokens } = useTheme();
  const queryClient = useQueryClient();
  const enqueueOffline = useOfflineQueueStore((s) => s.enqueue);

  const [activeTab, setActiveTab] = useState<'today' | 'progress' | 'cardio'>('today');
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup>('chest');
  const [exercises, setExercises] = useState<GeneratedExercise[]>([]);
  const [programName, setProgramName] = useState('Body Forge Session');
  const [sessionActive, setSessionActive] = useState(false);
  const [keepAwakePreferred, setKeepAwakePreferred] = useState(true);
  const [restSecondsLeft, setRestSecondsLeft] = useState(0);
  const [overallRPE, setOverallRPE] = useState(7);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const keepAwakeActive =
    activeTab === 'today' && keepAwakePreferred && (sessionActive || restSecondsLeft > 0);
  useKeepAwakeGuard(keepAwakeActive, 'body-forge-workout');

  useEffect(() => {
    if (restSecondsLeft <= 0) return undefined;
    const id = setInterval(() => {
      setRestSecondsLeft((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [restSecondsLeft]);

  const scheduleQuery = useQuery({
    queryKey: ['bodyForge', 'schedule'],
    queryFn: fetchBodyForgeSchedule,
  });

  const sessionQuery = useQuery({
    queryKey: ['bodyForge', 'session', muscleGroup],
    queryFn: () => generateBodyForgeSession(muscleGroup),
  });

  const statsQuery = useQuery({
    queryKey: ['bodyForge', 'stats'],
    queryFn: fetchBodyForgeStats,
    enabled: activeTab === 'progress',
  });

  const progressionQuery = useQuery({
    queryKey: ['bodyForge', 'progression'],
    queryFn: fetchBodyForgeProgression,
    enabled: activeTab === 'progress',
  });

  useEffect(() => {
    if (sessionQuery.data) {
      setProgramName(sessionQuery.data.programName || 'Body Forge Session');
      setExercises(
        (sessionQuery.data.exercises || []).map((ex) => ({
          ...ex,
          sets: (ex.sets || []).map((s) => ({
            ...s,
            actualReps: s.actualReps || s.targetReps || 0,
            actualHoldSec: s.actualHoldSec || s.targetHoldSec || 0,
          })),
        }))
      );
    }
  }, [sessionQuery.data]);

  const swapMutation = useMutation({
    mutationFn: ({ exerciseKey, direction }: { exerciseKey: string; direction: 'easier' | 'harder' }) =>
      swapBodyForgeExercise(exerciseKey, direction),
    onSuccess: (replacement, vars) => {
      const nextKey =
        (replacement as unknown as { key?: string; exerciseKey?: string }).exerciseKey ||
        (replacement as unknown as { key?: string }).key ||
        vars.exerciseKey;
      setExercises((prev) =>
        prev.map((ex) => {
          if (ex.exerciseKey !== vars.exerciseKey) return ex;
          const isIso = Boolean(replacement.isIsometric);
          const repSets: WorkoutSetEntry[] = ex.sets.map((s) => ({
            ...s,
            actualReps: isIso ? 0 : s.targetReps || 8,
            actualHoldSec: isIso ? s.targetHoldSec || 20 : 0,
          }));
          return {
            ...ex,
            exerciseKey: nextKey,
            name: replacement.name || ex.name,
            isIsometric: isIso,
            sets: repSets,
          };
        })
      );
      setFeedback(`Swapped to ${replacement.name || 'variation'}.`);
    },
    onError: (err) => {
      setFeedback(err instanceof Error ? err.message : 'No variation available in that direction.');
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      const idem = makeIdempotencyKey('bf_workout');
      const payload = {
        muscleGroup,
        programName,
        durationMin: 30,
        exercises: exercises.map((ex) => ({
          exerciseId: ex.exerciseId,
          exerciseKey: ex.exerciseKey,
          name: ex.name,
          muscleGroup: ex.muscleGroup || muscleGroup,
          isIsometric: Boolean(ex.isIsometric),
          sets: ex.sets,
        })),
        overallRPE,
        notes: notes.trim(),
        rpeMode: 'quick' as const,
      };
      try {
        return await submitBodyForgeSession(payload, idem);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'POST',
            path: '/bodyweight/session/submit',
            body: payload,
            label: `Workout: ${muscleGroup}`,
            idempotencyKey: idem,
          });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      const queued = Boolean((res as { queued?: boolean } | null)?.queued);
      setSessionActive(false);
      setRestSecondsLeft(0);
      setFeedback(queued ? 'Workout saved offline for sync.' : 'Workout saved and progression updated.');
      void queryClient.invalidateQueries({ queryKey: ['bodyForge'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => {
      setFeedback(err instanceof Error ? err.message : 'Could not submit workout.');
    },
  });

  const toggleSetDone = (exIdx: number, setIdx: number) => {
    setSessionActive(true);
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) => (j === setIdx ? { ...s, completed: !s.completed } : s)),
        };
      })
    );
  };

  const adjustSetValue = (exIdx: number, setIdx: number, delta: number) => {
    setSessionActive(true);
    setExercises((prev) =>
      prev.map((ex, i) => {
        if (i !== exIdx) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s, j) => {
            if (j !== setIdx) return s;
            if (ex.isIsometric) {
              return { ...s, actualHoldSec: Math.max(0, (s.actualHoldSec || 0) + delta * 5) };
            }
            return { ...s, actualReps: Math.max(0, (s.actualReps || 0) + delta) };
          }),
        };
      })
    );
  };

  if (activeTab === 'cardio') {
    return (
      <ScreenContainer scroll={false}>
        <View style={styles.tabBar}>
          {(['today', 'progress', 'cardio'] as const).map((tab) => (
            <Pressable
              key={tab}
              testID={`bf-tab-${tab}`}
              onPress={() => setActiveTab(tab)}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: activeTab === tab ? tokens.accentTint : tokens.bgSurface,
                  borderColor: activeTab === tab ? tokens.accent : tokens.borderSubtle,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabText,
                  { color: activeTab === tab ? tokens.accentText : tokens.textSecondary },
                ]}
              >
                {tab.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
        <CardioMapScreen embedded />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <View style={styles.tabBar}>
        {(['today', 'progress', 'cardio'] as const).map((tab) => (
          <Pressable
            key={tab}
            testID={`bf-tab-${tab}`}
            onPress={() => setActiveTab(tab)}
            style={[
              styles.tabBtn,
              {
                backgroundColor: activeTab === tab ? tokens.accentTint : tokens.bgSurface,
                borderColor: activeTab === tab ? tokens.accent : tokens.borderSubtle,
              },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                { color: activeTab === tab ? tokens.accentText : tokens.textSecondary },
              ]}
            >
              {tab.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {activeTab === 'progress' ? (
        <View style={styles.stack}>
          <Card>
            <Text style={[styles.title, { color: tokens.textPrimary }]}>Body Forge Progress</Text>
            <Text style={[styles.bodyText, { color: tokens.textSecondary }]}>
              Total Sessions: {statsQuery.data?.totalSessions ?? 0} | Streak: {statsQuery.data?.streak ?? 0} days
            </Text>
            <Text style={[styles.caption, { color: tokens.textMuted }]}>
              Level: {String((progressionQuery.data as { level?: number } | undefined)?.level ?? 1)} | Tier:{' '}
              {String((progressionQuery.data as { tier?: string } | undefined)?.tier ?? 'Foundation')}
            </Text>
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Personal Records</Text>
            {(statsQuery.data?.personalRecords || []).length === 0 ? (
              <Text style={[styles.caption, { color: tokens.textMuted }]}>
                Complete a session to record your first personal records.
              </Text>
            ) : (
              (statsQuery.data?.personalRecords || []).slice(0, 6).map((pr, idx) => (
                <Text key={idx} style={[styles.bodyText, { color: tokens.textPrimary }]}>
                  {String(pr.exerciseName || pr.exerciseKey || 'Exercise')}: {String(pr.bestReps || pr.bestHoldSec || 0)}
                </Text>
              ))
            )}
          </Card>
        </View>
      ) : (
        <View style={styles.stack}>
          <View style={styles.rowBetween}>
            <Badge
              label={keepAwakeActive ? 'Screen Awake ON' : 'Screen Awake Ready'}
              tone={keepAwakeActive ? 'success' : 'neutral'}
            />
            <Button
              label={keepAwakePreferred ? 'Awake Guard: ON' : 'Awake Guard: OFF'}
              variant="ghost"
              onPress={() => setKeepAwakePreferred((v) => !v)}
            />
          </View>

          <Text style={[styles.title, { color: tokens.textPrimary }]}>{programName}</Text>
          {scheduleQuery.data?.todayFocus ? (
            <Text style={[styles.caption, { color: tokens.textSecondary }]}>
              Today Focus: {String(scheduleQuery.data.todayFocus)}
            </Text>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {MUSCLE_GROUPS.map((mg) => {
              const selected = muscleGroup === mg;
              return (
                <Pressable
                  key={mg}
                  testID={`muscle-chip-${mg}`}
                  onPress={() => setMuscleGroup(mg)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: selected ? tokens.accent : tokens.bgSurface,
                      borderColor: selected ? tokens.accent : tokens.borderSubtle,
                    },
                  ]}
                >
                  <Text style={{ color: selected ? tokens.accentInk : tokens.textPrimary, fontWeight: '600' }}>
                    {mg.toUpperCase()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Card elevated>
            <View style={styles.rowBetween}>
              <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
                Rest Timer: {restSecondsLeft > 0 ? formatDurationSec(restSecondsLeft) : 'Idle'}
              </Text>
              <Button
                testID="bf-start-session-btn"
                label={sessionActive ? 'Session Active' : 'Start Workout'}
                variant={sessionActive ? 'secondary' : 'primary'}
                onPress={() => setSessionActive(true)}
              />
            </View>
            <View style={styles.rowGap}>
              <Button label="Rest 60s" variant="secondary" onPress={() => { setSessionActive(true); setRestSecondsLeft(60); }} style={styles.flexOne} />
              <Button label="Rest 90s" variant="secondary" onPress={() => { setSessionActive(true); setRestSecondsLeft(90); }} style={styles.flexOne} />
              <Button label="Reset" variant="ghost" onPress={() => setRestSecondsLeft(0)} />
            </View>
          </Card>

          {exercises.map((ex, exIdx) => (
            <Card key={`${ex.exerciseKey}_${exIdx}`}>
              <View style={styles.rowBetween}>
                <View style={styles.flexOne}>
                  <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>{ex.name}</Text>
                  <Text style={[styles.caption, { color: tokens.textMuted }]}>
                    {ex.isIsometric ? 'Isometric Hold (seconds)' : 'Dynamic Reps'}
                  </Text>
                </View>
              </View>

              <View style={styles.rowGap}>
                <Button
                  label="Easier"
                  variant="secondary"
                  onPress={() => swapMutation.mutate({ exerciseKey: ex.exerciseKey, direction: 'easier' })}
                  style={styles.flexOne}
                />
                <Button
                  label="Harder"
                  variant="secondary"
                  onPress={() => swapMutation.mutate({ exerciseKey: ex.exerciseKey, direction: 'harder' })}
                  style={styles.flexOne}
                />
              </View>

              {ex.sets.map((s, setIdx) => {
                const val = ex.isIsometric ? s.actualHoldSec : s.actualReps;
                const unit = ex.isIsometric ? 's' : 'reps';
                return (
                  <View
                    key={s.setNumber}
                    style={[
                      styles.setRow,
                      {
                        backgroundColor: s.completed ? tokens.successTint : tokens.bgInset,
                        borderColor: s.completed ? tokens.successBorder : tokens.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={[styles.setLabel, { color: tokens.textPrimary }]}>
                      Set {s.setNumber}: {val} {unit}
                    </Text>
                    <View style={styles.setActions}>
                      <Pressable
                        testID={`set-dec-${exIdx}-${setIdx}`}
                        onPress={() => adjustSetValue(exIdx, setIdx, -1)}
                        style={[styles.stepBtn, { borderColor: tokens.borderSubtle, backgroundColor: tokens.bgSurface }]}
                      >
                        <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>-</Text>
                      </Pressable>
                      <Pressable
                        testID={`set-inc-${exIdx}-${setIdx}`}
                        onPress={() => adjustSetValue(exIdx, setIdx, 1)}
                        style={[styles.stepBtn, { borderColor: tokens.borderSubtle, backgroundColor: tokens.bgSurface }]}
                      >
                        <Text style={{ color: tokens.textPrimary, fontWeight: '700' }}>+</Text>
                      </Pressable>
                      <Pressable
                        testID={`set-done-${exIdx}-${setIdx}`}
                        onPress={() => toggleSetDone(exIdx, setIdx)}
                        style={[
                          styles.doneBtn,
                          {
                            backgroundColor: s.completed ? tokens.success : tokens.bgSurface,
                            borderColor: s.completed ? tokens.success : tokens.borderSubtle,
                          },
                        ]}
                      >
                        <Text style={{ color: s.completed ? '#FFFFFF' : tokens.textPrimary, fontWeight: '700', fontSize: 12 }}>
                          {s.completed ? 'Done' : 'Log'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </Card>
          ))}

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Session RPE & Finish</Text>
            <View style={styles.rowGap}>
              {RPE_OPTIONS.map((rpe) => {
                const selected = overallRPE === rpe;
                return (
                  <Pressable
                    key={rpe}
                    onPress={() => setOverallRPE(rpe)}
                    style={[
                      styles.rpeChip,
                      {
                        backgroundColor: selected ? tokens.accent : tokens.bgInset,
                        borderColor: selected ? tokens.accent : tokens.borderSubtle,
                      },
                    ]}
                  >
                    <Text style={{ color: selected ? tokens.accentInk : tokens.textPrimary, fontWeight: '700' }}>
                      {rpe}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Input
              label="Session Notes"
              value={notes}
              onChangeText={setNotes}
              placeholder="Optional form or energy notes"
            />
            {feedback ? (
              <Text style={[styles.feedbackText, { color: tokens.accentText }]}>{feedback}</Text>
            ) : null}
            <Button
              testID="bf-submit-session-btn"
              label="Finish & Save Workout"
              disabled={exercises.length === 0}
              loading={submitMutation.isPending}
              onPress={() => submitMutation.mutate()}
            />
          </Card>
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SPACING[4] },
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
  title: { fontSize: TYPOGRAPHY.h2, fontWeight: '700' },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  bodyText: { fontSize: TYPOGRAPHY.secondary },
  caption: { fontSize: TYPOGRAPHY.caption },
  feedbackText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACING[2] },
  rowGap: { flexDirection: 'row', gap: SPACING[2] },
  flexOne: { flex: 1 },
  chipsRow: { gap: SPACING[2], paddingVertical: SPACING[1] },
  chip: {
    minHeight: MIN_TOUCH_TARGET,
    paddingHorizontal: SPACING[4],
    borderRadius: RADII.full,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  setRow: {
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
  setLabel: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  setActions: { flexDirection: 'row', alignItems: 'center', gap: SPACING[2] },
  stepBtn: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBtn: {
    minWidth: 56,
    height: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING[2],
  },
  rpeChip: {
    flex: 1,
    minHeight: MIN_TOUCH_TARGET,
    borderRadius: RADII.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
