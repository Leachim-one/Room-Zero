import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  startCognitiveDrill,
  submitCognitiveDrill,
  type DrillQuestionItem,
  type DrillTrack,
} from '@/api/p4Modules.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { useKeepAwakeGuard } from '@/hooks/useKeepAwakeGuard';
import { SPACING, TYPOGRAPHY } from '@/theme';

const TRACKS: DrillTrack[] = ['maths', 'working_memory', 'logic', 'processing_speed'];

export function DrillsScreen() {
  const { tokens } = useTheme();
  const router = useRouter();

  const [track, setTrack] = useState<DrillTrack>('maths');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [questions, setQuestions] = useState<DrillQuestionItem[]>([]);
  const [answersMap, setAnswersMap] = useState<Record<string, string>>({});
  const [resultText, setResultText] = useState<string | null>(null);

  useKeepAwakeGuard(Boolean(sessionId), 'cognitive-drill-active');

  const startMutation = useMutation({
    mutationFn: () => startCognitiveDrill(track),
    onSuccess: (data) => {
      setResultText(null);
      setSessionId(data.sessionId);
      setQuestions(data.questions || []);
      setAnswersMap({});
    },
  });

  const submitMutation = useMutation({
    mutationFn: () => {
      if (!sessionId) throw new Error('Start a drill first.');
      const payload = questions.map((q) => ({
        id: q.id,
        answer: answersMap[q.id] || '',
      }));
      return submitCognitiveDrill(track, sessionId, payload);
    },
    onSuccess: (res) => {
      setSessionId(null);
      setQuestions([]);
      setResultText(
        `Drill submitted. Score: ${res.score ?? 100}% (${res.correctCount ?? 0}/${res.totalCount ?? 0}).`
      );
    },
  });

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge
          label={sessionId ? 'Screen Awake ON' : 'Cognitive Drills'}
          tone={sessionId ? 'success' : 'info'}
        />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Cognitive Drills</Text>
      </View>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Select Drill Track</Text>
        <View style={styles.grid}>
          {TRACKS.map((t) => (
            <Button
              key={t}
              testID={`drill-track-${t}`}
              label={t.replace('_', ' ').toUpperCase()}
              variant={track === t ? 'primary' : 'secondary'}
              onPress={() => setTrack(t)}
              style={styles.trackBtn}
            />
          ))}
        </View>
        <Button
          testID="drill-start-btn"
          label="Start Drill"
          loading={startMutation.isPending}
          onPress={() => startMutation.mutate()}
        />
      </Card>

      {resultText ? (
        <Card elevated>
          <Text style={[styles.statusText, { color: tokens.successText }]}>{resultText}</Text>
        </Card>
      ) : null}

      {sessionId && questions.length > 0 ? (
        <Card>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Questions</Text>
          {questions.slice(0, 10).map((q, idx) => (
            <Input
              key={q.id}
              testID={`drill-q-${q.id}`}
              label={`Q${idx + 1}: ${q.prompt || q.question || 'Answer'}`}
              value={answersMap[q.id] || ''}
              onChangeText={(val) => setAnswersMap((prev) => ({ ...prev, [q.id]: val }))}
              placeholder="Your answer"
            />
          ))}
          <Button
            testID="drill-submit-btn"
            label="Submit Answers"
            loading={submitMutation.isPending}
            onPress={() => submitMutation.mutate()}
          />
        </Card>
      ) : null}

      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACING[2] },
  trackBtn: { minWidth: '46%', flex: 1 },
});
