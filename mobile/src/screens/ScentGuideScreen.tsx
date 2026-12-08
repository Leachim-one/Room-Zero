import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { formatCurrencyAmount } from '@room-zero/shared';
import { fetchScentCatalog, toggleScentShelf } from '@/api/p4Modules.api';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { useTheme } from '@/hooks/useTheme';
import { RADII, SPACING, TYPOGRAPHY } from '@/theme';

export function ScentGuideScreen() {
  const { tokens } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const catalogQuery = useQuery({
    queryKey: ['scent', 'catalog', search],
    queryFn: () => fetchScentCatalog(search),
  });

  const shelfMutation = useMutation({
    mutationFn: (slug: string) => toggleScentShelf(slug, 'wishlist'),
    onSuccess: () => {
      setFeedback('Saved fragrance to wishlist.');
      void queryClient.invalidateQueries({ queryKey: ['scent', 'catalog'] });
    },
  });

  const items = catalogQuery.data?.items || [];
  const budgetVerdict = catalogQuery.data?.budgetCheck?.verdict;

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label="Scent Lab" tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Scent Guide</Text>
        {budgetVerdict ? (
          <Text style={[styles.caption, { color: tokens.textSecondary }]}>
            Treasury Budget Check: {budgetVerdict}
          </Text>
        ) : null}
      </View>

      {feedback ? (
        <Card elevated>
          <Text style={[styles.statusText, { color: tokens.accentText }]}>{feedback}</Text>
        </Card>
      ) : null}

      <Card>
        <Input
          testID="scent-search-input"
          label="Search Perfumes"
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, house, or notes..."
        />
        {items.slice(0, 15).map((item) => (
          <View
            key={item.slug}
            style={[styles.itemRow, { backgroundColor: tokens.bgInset, borderColor: tokens.borderSubtle }]}
          >
            <View style={styles.flexOne}>
              <Text style={[styles.rowTitle, { color: tokens.textPrimary }]}>{item.name}</Text>
              <Text style={[styles.caption, { color: tokens.textSecondary }]}>
                {item.brand || 'House'} | {item.family || 'Signature'}
                {item.priceNgn ? ` | ${formatCurrencyAmount(item.priceNgn, { currency: 'NGN' })}` : ''}
              </Text>
            </View>
            <Button
              testID={`scent-shelf-${item.slug}`}
              label={item.shelfStatus === 'wishlist' ? 'Saved' : 'Wishlist'}
              variant="secondary"
              onPress={() => shelfMutation.mutate(item.slug)}
            />
          </View>
        ))}
      </Card>

      <Button label="Back" variant="secondary" onPress={() => router.back()} />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  rowTitle: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  caption: { fontSize: TYPOGRAPHY.caption },
  statusText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  flexOne: { flex: 1 },
  itemRow: {
    borderRadius: RADII.md,
    borderWidth: 1,
    padding: SPACING[3],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[2],
  },
});
