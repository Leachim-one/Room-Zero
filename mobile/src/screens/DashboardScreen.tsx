import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DEFAULT_TIMEZONE, formatCurrencyAmount } from '@room-zero/shared';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Badge } from '@/components/Badge';
import { Button } from '@/components/Button';
import { OfflineBanner } from '@/components/OfflineBanner';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { todayLocalDateKey } from '@/utils/time';
import { SPACING, TYPOGRAPHY } from '@/theme';

export function DashboardScreen() {
  const { tokens } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const todayKey = todayLocalDateKey(user?.timezone || DEFAULT_TIMEZONE);

  return (
    <ScreenContainer>
      <OfflineBanner />

      <View style={styles.header}>
        <Badge label={`Local Date: ${todayKey} (${user?.timezone || DEFAULT_TIMEZONE})`} tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>
          {user?.name ? `Room Zero, ${user.name}` : 'Room Zero Command'}
        </Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Android workspace connected to your single Node and MongoDB backend.
        </Text>
      </View>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Today Summary</Text>
        <Text style={[styles.cardBody, { color: tokens.textSecondary }]}>
          Phase 2 app shell is live. Full P1 screens (Today's Why, Body Forge, Cardio GPS, Treasury, and Notifications) roll out in Phase 3.
        </Text>
        <View style={styles.row}>
          <Button
            label="Open Training"
            variant="secondary"
            onPress={() => router.push('/(tabs)/training')}
            style={styles.flexBtn}
          />
          <Button
            label="Open Treasury"
            onPress={() => router.push('/(tabs)/treasury')}
            style={styles.flexBtn}
          />
        </View>
      </Card>

      <Card elevated>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Shared Formatting Ready</Text>
        <Text style={[styles.cardBody, { color: tokens.textSecondary }]}>
          Currency engine sample: {formatCurrencyAmount(0, { currency: 'NGN' })}
        </Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: SPACING[2],
  },
  title: {
    fontSize: TYPOGRAPHY.h1,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: TYPOGRAPHY.secondary,
    lineHeight: 20,
  },
  cardTitle: {
    fontSize: TYPOGRAPHY.h3,
    fontWeight: '700',
  },
  cardBody: {
    fontSize: TYPOGRAPHY.secondary,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING[3],
  },
  flexBtn: {
    flex: 1,
  },
});
