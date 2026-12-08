import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { SPACING, TYPOGRAPHY } from '@/theme';

export function MoreScreen() {
  const { tokens, mode, setMode } = useTheme();
  const { user, signOut, signOutAll } = useAuth();
  const router = useRouter();

  const nextTheme = mode === 'dark' ? 'light' : mode === 'light' ? 'system' : 'dark';

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label={`Theme: ${mode.toUpperCase()}`} tone="neutral" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>More & Account</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          {user?.email || 'Signed in on Android'}
        </Text>
      </View>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Preferences & Modules</Text>
        <Button
          label="Notification & Push Settings"
          variant="secondary"
          onPress={() => router.push('/settings/notifications')}
        />
        <Button
          label={`Switch Theme (Current: ${mode})`}
          variant="secondary"
          onPress={() => setMode(nextTheme)}
        />
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Session Controls</Text>
        <Button label="Sign Out This Device" variant="secondary" onPress={signOut} />
        <Button label="Log Out All Devices" variant="danger" onPress={signOutAll} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  subtitle: { fontSize: TYPOGRAPHY.secondary },
  cardTitle: { fontSize: TYPOGRAPHY.h3, fontWeight: '700' },
});
