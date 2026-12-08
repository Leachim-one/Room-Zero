import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { DEFAULT_CHANNEL_PREFS, PUSH_TYPE_KEYS } from '@room-zero/shared';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { useTheme } from '@/hooks/useTheme';
import { SPACING, TYPOGRAPHY } from '@/theme';

export function NotificationSettingsPlaceholderScreen() {
  const { tokens } = useTheme();
  const router = useRouter();

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label="Server Owned Schedules" tone="info" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Notification Channels</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Telegram and Android Push schedules run on your Node backend even when this app is closed.
        </Text>
      </View>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Default Channel Routing</Text>
        {PUSH_TYPE_KEYS.map((key) => (
          <View key={key} style={styles.row}>
            <Text style={[styles.keyText, { color: tokens.textPrimary }]}>{key}</Text>
            <Text style={[styles.valText, { color: tokens.accentText }]}>
              {DEFAULT_CHANNEL_PREFS[key].toUpperCase()}
            </Text>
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
  subtitle: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: SPACING[1],
  },
  keyText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
  valText: { fontSize: TYPOGRAPHY.secondary, fontWeight: '700' },
});
