import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  DEFAULT_TIMEZONE,
  evaluateRollingChessHabit,
  getLocalDateKey,
} from '@room-zero/shared';
import {
  fetchChessGames,
  fetchChessLeaks,
  fetchChessProfile,
  fetchNextChessPuzzle,
  submitChessPuzzleAttempt,
} from '@/api/chess.api';
import { toggleDayChecklist } from '@/api/dashboard.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { todayLocalDateKey } from '@/utils/time';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';

export function ChessScreen() {
  const { tokens } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();

  const tz = user?.timezone || DEFAULT_TIMEZONE;
  const todayKey = todayLocalDateKey(tz);

  const [moveAnswer, setMoveAnswer] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const profileQuery = useQuery({
    queryKey: ['chess', 'profile'],
    queryFn: fetchChessProfile,
  });

  const gamesQuery = useQuery({
    queryKey: ['chess', 'games'],
    queryFn: fetchChessGames,
  });

  const leaksQuery = useQuery({
    queryKey: ['chess', 'leaks'],
    queryFn: fetchChessLeaks,
  });

  const puzzleQuery = useQuery({
    queryKey: ['chess', 'puzzle-next'],
    queryFn: fetchNextChessPuzzle,
  });

  const games = Array.isArray(gamesQuery.data)
    ? gamesQuery.data
    : gamesQuery.data?.games || [];

  const habitEval = useMemo(() => {
    const profileDates = profileQuery.data?.habitStatus?.playedLocalDates || [];
    const gameDates = games
      .map((g) => (g.createdAt ? getLocalDateKey(String(g.createdAt), tz) : ''))
      .filter(Boolean);
    return evaluateRollingChessHabit([...profileDates, ...gameDates], todayKey, 5);
  }, [games, profileQuery.data?.habitStatus?.playedLocalDates, todayKey, tz]);

  const markHabitMutation = useMutation({
    mutationFn: () => toggleDayChecklist('chess', true),
    onSuccess: () => {
      setFeedback('Today marked done for Chess Lab.');
      void queryClient.invalidateQueries({ queryKey: ['chess'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const puzzleAttemptMutation = useMutation({
    mutationFn: async (solved: boolean) => {
      const puz = puzzleQuery.data?.puzzle || puzzleQuery.data;
      const pid = String(puz?._id || puz?.id || puz?.puzzleId || '');
      if (!pid) throw new Error('No active puzzle loaded.');
      return submitChessPuzzleAttempt(pid, {
        solved,
        timeSpentMs: 12000,
      });
    },
    onSuccess: (_res, solved) => {
      setMoveAnswer('');
      setFeedback(solved ? 'Puzzle marked solved.' : 'Puzzle attempt recorded.');
      void queryClient.invalidateQueries({ queryKey: ['chess', 'puzzle-next'] });
    },
  });

  const puzzle = puzzleQuery.data?.puzzle || puzzleQuery.data;
  const leaksObj = leaksQuery.data as { leaks?: Array<{ summary?: string; label?: string }> } | undefined;
  const leaksList = Array.isArray(leaksObj?.leaks) ? leaksObj.leaks : [];

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge
          label={`7d Habit: ${habitEval.playedCount}/${habitEval.requiredDays} days`}
          tone={habitEval.compliant ? 'success' : 'warning'}
        />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Chess Lab</Text>
      </View>

      {feedback ? (
        <Card elevated>
          <Text style={[styles.statusText, { color: tokens.accentText }]}>{feedback}</Text>
        </Card>
      ) : null}

      {/* Rolling 7-day / 5-distinct-days habit */}
      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
          Rolling 7-Day Discipline (Goal: 5 Distinct Days)
        </Text>
        <View style={styles.windowRow}>
          {habitEval.window.map((day) => (
            <View
              key={day.dateKey}
              style={[
                styles.dayPill,
                {
                  backgroundColor: day.played ? tokens.successTint : tokens.bgInset,
                  borderColor: day.played ? tokens.successBorder : tokens.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.caption, { color: day.played ? tokens.successText : tokens.textMuted }]}>
                {day.dateKey.slice(8)}
              </Text>
            </View>
          ))}
        </View>
        <Button
          testID="chess-mark-today-btn"
          label={habitEval.todayPlayed ? 'Today Complete' : 'Mark Chess Done Today'}
          variant={habitEval.todayPlayed ? 'secondary' : 'primary'}
          loading={markHabitMutation.isPending}
          onPress={() => markHabitMutation.mutate()}
        />
      </Card>

      {/* Profile */}
      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Player Profile</Text>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          Rapid Rating: {profileQuery.data?.rating ?? 400} | Games: {profileQuery.data?.gamesPlayed ?? games.length} | Puzzle Rating: {profileQuery.data?.puzzleRating ?? 800}
        </Text>
      </Card>

      {/* Puzzle */}
      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Tactical Puzzle</Text>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          {puzzle?.prompt || `Puzzle Rating ${puzzle?.rating ?? 800} | FEN loaded`}
        </Text>
        <Input
          testID="chess-puzzle-move-input"
          label="Candidate Move"
          value={moveAnswer}
          onChangeText={setMoveAnswer}
          placeholder="e.g. Qh5+"
        />
        <View style={styles.rowGap}>
          <Button
            testID="chess-puzzle-solve-btn"
            label="Submit Solved"
            loading={puzzleAttemptMutation.isPending}
            onPress={() => puzzleAttemptMutation.mutate(true)}
            style={styles.flexOne}
          />
          <Button
            label="Mark Missed"
            variant="secondary"
            loading={puzzleAttemptMutation.isPending}
            onPress={() => puzzleAttemptMutation.mutate(false)}
            style={styles.flexOne}
          />
        </View>
      </Card>

      <Card elevated>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Recent Games & Leaks</Text>
        <Text style={[styles.caption, { color: tokens.textSecondary }]}>
          Recent recorded games: {games.length} | Tracked leaks: {leaksList.length}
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
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  windowRow: { flexDirection: 'row', gap: SPACING[1] },
  dayPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: RADII.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowGap: { flexDirection: 'row', gap: SPACING[2] },
  flexOne: { flex: 1 },
});
