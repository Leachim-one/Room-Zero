import React, { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  addIgboItem,
  fetchDueSrsQueue,
  fetchEnglishWords,
  fetchFrenchWords,
  fetchIgboItems,
  fetchIgboLadder,
  fetchIgboStats,
  gradeSrsCard,
} from '@/api/languages.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { makeIdempotencyKey, useOfflineQueueStore } from '@/state/offlineQueueStore';
import { MIN_TOUCH_TARGET, RADII, SPACING, TYPOGRAPHY } from '@/theme';

type LangTab = 'igbo' | 'french' | 'english' | 'srs';

export function LanguagesScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const enqueueOffline = useOfflineQueueStore((s) => s.enqueue);

  const [tab, setTab] = useState<LangTab>('igbo');
  const [igboPhrase, setIgboPhrase] = useState('');
  const [igboMeaning, setIgboMeaning] = useState('');
  const [wordSearch, setWordSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const igboStatsQuery = useQuery({
    queryKey: ['languages', 'igbo', 'stats'],
    queryFn: fetchIgboStats,
    enabled: tab === 'igbo',
  });

  const igboLadderQuery = useQuery({
    queryKey: ['languages', 'igbo', 'ladder'],
    queryFn: fetchIgboLadder,
    enabled: tab === 'igbo',
  });

  const igboItemsQuery = useQuery({
    queryKey: ['languages', 'igbo', 'items'],
    queryFn: fetchIgboItems,
    enabled: tab === 'igbo',
  });

  const frenchQuery = useQuery({
    queryKey: ['languages', 'french', wordSearch],
    queryFn: () => fetchFrenchWords(wordSearch),
    enabled: tab === 'french',
  });

  const englishQuery = useQuery({
    queryKey: ['languages', 'english', wordSearch],
    queryFn: () => fetchEnglishWords(wordSearch),
    enabled: tab === 'english',
  });

  const srsQuery = useQuery({
    queryKey: ['languages', 'srs', 'due'],
    queryFn: fetchDueSrsQueue,
    enabled: tab === 'srs',
  });

  const addIgboMutation = useMutation({
    mutationFn: async () => {
      if (!igboPhrase.trim() || !igboMeaning.trim()) {
        throw new Error('Enter both an Igbo phrase and its English meaning.');
      }
      const payload = {
        igbo: igboPhrase.trim(),
        english: igboMeaning.trim(),
        level: 'A1',
        type: 'phrase',
      };
      const idem = makeIdempotencyKey('igbo_item');
      try {
        await addIgboItem(payload, idem);
        return { queued: false };
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('status 4')) {
          await enqueueOffline({
            method: 'POST',
            path: '/languages/igbo/items',
            body: payload,
            label: `Igbo phrase: ${payload.igbo}`,
            idempotencyKey: idem,
          });
          return { queued: true };
        }
        throw err;
      }
    },
    onSuccess: (res) => {
      setIgboPhrase('');
      setIgboMeaning('');
      setFeedback(res.queued ? 'Phrase saved offline for sync.' : 'Igbo phrase saved.');
      void queryClient.invalidateQueries({ queryKey: ['languages', 'igbo'] });
    },
    onError: (err) => {
      setFeedback(err instanceof Error ? err.message : 'Could not save phrase.');
    },
  });

  const srsMutation = useMutation({
    mutationFn: ({ id, quality }: { id: string; quality: 1 | 4 | 5 }) =>
      gradeSrsCard(id, quality),
    onSuccess: () => {
      setFeedback('SRS review logged.');
      void queryClient.invalidateQueries({ queryKey: ['languages', 'srs'] });
    },
  });

  const igboItems = Array.isArray(igboItemsQuery.data)
    ? igboItemsQuery.data
    : igboItemsQuery.data?.items || [];
  const frenchWords = Array.isArray(frenchQuery.data)
    ? frenchQuery.data
    : frenchQuery.data?.words || [];
  const englishWords = Array.isArray(englishQuery.data)
    ? englishQuery.data
    : englishQuery.data?.words || [];
  const srsCards = srsQuery.data?.items || srsQuery.data?.due || [];

  return (
    <ScreenContainer>
      <RefreshControl
        refreshing={igboItemsQuery.isRefetching || srsQuery.isRefetching}
        onRefresh={() => void queryClient.invalidateQueries({ queryKey: ['languages'] })}
      />

      <View style={styles.header}>
        <Badge label="Languages & Igbo Studio" tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Languages</Text>
      </View>

      <View style={styles.tabBar}>
        {(['igbo', 'french', 'english', 'srs'] as const).map((t) => {
          const active = tab === t;
          return (
            <Pressable
              key={t}
              testID={`lang-tab-${t}`}
              onPress={() => setTab(t)}
              style={[
                styles.tabBtn,
                {
                  backgroundColor: active ? tokens.accentTint : tokens.bgSurface,
                  borderColor: active ? tokens.accent : tokens.borderSubtle,
                },
              ]}
            >
              <Text style={[styles.tabText, { color: active ? tokens.accentText : tokens.textSecondary }]}>
                {t.toUpperCase()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {feedback ? (
        <Card elevated>
          <Text style={[styles.statusText, { color: tokens.accentText }]}>{feedback}</Text>
        </Card>
      ) : null}

      {tab === 'igbo' ? (
        <View style={styles.stack}>
          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Igbo Studio Progress</Text>
            <Text style={[styles.caption, { color: tokens.textSecondary }]}>
              Saved items: {igboItems.length} | Ladder levels:{' '}
              {(igboLadderQuery.data?.levels || []).length} | Speaking drills:{' '}
              {String(igboStatsQuery.data?.totalDrills ?? igboStatsQuery.data?.completedDrills ?? 0)}
            </Text>
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Add Igbo Phrase</Text>
            <Input
              testID="igbo-phrase-input"
              label="Igbo"
              value={igboPhrase}
              onChangeText={setIgboPhrase}
              placeholder="e.g. Kedu ka i mere?"
            />
            <Input
              testID="igbo-english-input"
              label="English Meaning"
              value={igboMeaning}
              onChangeText={setIgboMeaning}
              placeholder="e.g. How are you?"
            />
            <Button
              testID="igbo-add-btn"
              label="Save Phrase"
              loading={addIgboMutation.isPending}
              onPress={() => addIgboMutation.mutate()}
            />
          </Card>

          <Card>
            <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Igbo Phrase Bank</Text>
            {igboItems.slice(0, 12).map((item, idx) => (
              <View
                key={String(item._id || item.id || idx)}
                style={[styles.listRow, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
              >
                <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>{item.igbo}</Text>
                <Text style={[styles.caption, { color: tokens.textSecondary }]}>{item.english}</Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}

      {tab === 'french' || tab === 'english' ? (
        <Card>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            {tab === 'french' ? 'French Vocabulary' : 'English Vocabulary'}
          </Text>
          <Input
            value={wordSearch}
            onChangeText={setWordSearch}
            placeholder="Filter words..."
          />
          {(tab === 'french' ? frenchWords : englishWords).slice(0, 20).map((w, idx) => (
            <View
              key={idx}
              style={[styles.listRow, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
            >
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                {String(w.word || w.term || w.french || w.english || '')}
              </Text>
              <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                {String(w.english || w.meaning || w.definition || w.example || '')}
              </Text>
            </View>
          ))}
        </Card>
      ) : null}

      {tab === 'srs' ? (
        <Card>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            Due SRS Review Queue ({srsCards.length})
          </Text>
          {srsCards.length === 0 ? (
            <Text style={[styles.caption, { color: tokens.textMuted }]}>No due cards right now.</Text>
          ) : (
            srsCards.slice(0, 8).map((card, idx) => {
              const id = String(card._id || card.id || idx);
              return (
                <View
                  key={id}
                  style={[styles.listRow, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
                >
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>
                    {card.word || card.phrase || 'Word'}
                  </Text>
                  <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                    {card.translation || card.meaning || ''}
                  </Text>
                  <View style={styles.rowGap}>
                    <Button
                      testID={`srs-again-${id}`}
                      label="Again"
                      variant="danger"
                      onPress={() => srsMutation.mutate({ id, quality: 1 })}
                      style={styles.flexOne}
                    />
                    <Button
                      testID={`srs-good-${id}`}
                      label="Good"
                      variant="secondary"
                      onPress={() => srsMutation.mutate({ id, quality: 4 })}
                      style={styles.flexOne}
                    />
                    <Button
                      testID={`srs-easy-${id}`}
                      label="Easy"
                      onPress={() => srsMutation.mutate({ id, quality: 5 })}
                      style={styles.flexOne}
                    />
                  </View>
                </View>
              );
            })
          )}
        </Card>
      ) : null}

      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  stack: { gap: SPACING[4] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  rowTitle: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  caption: { fontSize: TYPOGRAPHY.caption },
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  flexOne: { flex: 1 },
  rowGap: { flexDirection: 'row', gap: SPACING[2], paddingTop: SPACING[1] },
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
  listRow: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[3],
    gap: 4,
  },
});
