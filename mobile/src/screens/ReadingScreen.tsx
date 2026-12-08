import React, { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import {
  completeReadingChapter,
  fetchChapterText,
  fetchReadingOverview,
  type ReadingBookSummary,
} from '@/api/p4Modules.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { useTheme } from '@/hooks/useTheme';
import { useKeepAwakeGuard } from '@/hooks/useKeepAwakeGuard';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';

export function ReadingScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [selectedBook, setSelectedBook] = useState<ReadingBookSummary | null>(null);
  const [chapterIndex, setChapterIndex] = useState(0);
  const [readerAwake, setReaderAwake] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedId = String(selectedBook?._id || selectedBook?.id || '');
  useKeepAwakeGuard(Boolean(selectedId) && readerAwake, 'reading-book-view');

  const overviewQuery = useQuery({
    queryKey: ['reading', 'overview'],
    queryFn: fetchReadingOverview,
  });

  const chapterQuery = useQuery({
    queryKey: ['reading', 'chapter', selectedId, chapterIndex],
    queryFn: () => fetchChapterText(selectedId, chapterIndex),
    enabled: Boolean(selectedId),
  });

  const completeMutation = useMutation({
    mutationFn: () => completeReadingChapter(selectedId, chapterIndex),
    onSuccess: () => {
      setFeedback('Chapter marked complete.');
      void queryClient.invalidateQueries({ queryKey: ['reading'] });
    },
  });

  const books = overviewQuery.data?.books || [];

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge
          label={Boolean(selectedId) && readerAwake ? 'Screen Awake ON' : 'Reading Library'}
          tone={Boolean(selectedId) && readerAwake ? 'success' : 'info'}
        />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Reading Library</Text>
      </View>

      {feedback ? (
        <Card elevated>
          <Text style={[styles.statusText, { color: tokens.accentText }]}>{feedback}</Text>
        </Card>
      ) : null}

      <Card>
        <View style={styles.rowBetween}>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Your Books ({books.length})</Text>
          <View style={styles.rowGap}>
            <Text style={[styles.caption, { color: tokens.textSecondary }]}>Keep Awake</Text>
            <Switch value={readerAwake} onValueChange={setReaderAwake} />
          </View>
        </View>
        {books.length === 0 ? (
          <Text style={[styles.caption, { color: tokens.textMuted }]}>No books synced yet.</Text>
        ) : (
          books.slice(0, 10).map((b, idx) => {
            const bid = String(b._id || b.id || idx);
            return (
              <View
                key={bid}
                style={[styles.bookRow, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
              >
                <View style={styles.flexOne}>
                  <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>{b.title}</Text>
                  <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                    {b.author || 'Book'} | {Math.round(b.progressPct || 0)}% complete
                  </Text>
                </View>
                <Button
                  testID={`open-book-${bid}`}
                  label="Read"
                  variant="secondary"
                  onPress={() => {
                    setFeedback(null);
                    setSelectedBook(b);
                    setChapterIndex(b.currentChapterIndex || 0);
                  }}
                />
              </View>
            );
          })
        )}
      </Card>

      {selectedId ? (
        <Card>
          <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>
            {chapterQuery.data?.title || `${selectedBook?.title} (Chapter ${chapterIndex + 1})`}
          </Text>
          <Text style={[styles.bodyText, { color: tokens.textSecondary }]}>
            {chapterQuery.data?.text || chapterQuery.data?.content || 'Loading chapter text...'}
          </Text>
          <Button
            testID="reading-complete-chapter-btn"
            label="Complete Chapter"
            loading={completeMutation.isPending}
            onPress={() => completeMutation.mutate()}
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
  rowTitle: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  bodyText: { fontSize: TYPOGRAPHY.secondary, lineHeight: 21 },
  caption: { fontSize: TYPOGRAPHY.caption },
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: SPACING[2] },
  flexOne: { flex: 1 },
  bookRow: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[2],
  },
});
