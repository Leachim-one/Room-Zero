import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { useTheme } from '@/hooks/useTheme';
import { useAuth } from '@/hooks/useAuth';
import { useSecurityStore } from '@/state/securityStore';
import { SPACING, TYPOGRAPHY } from '@/theme';

export function MoreScreen() {
  const { tokens, mode, setMode } = useTheme();
  const { user, signOut, signOutAll } = useAuth();
  const router = useRouter();
  const biometricAppLockEnabled = useSecurityStore((s) => s.biometricAppLockEnabled);
  const treasuryBiometricLockEnabled = useSecurityStore((s) => s.treasuryBiometricLockEnabled);
  const setBiometricAppLock = useSecurityStore((s) => s.setBiometricAppLock);
  const setTreasuryBiometricLock = useSecurityStore((s) => s.setTreasuryBiometricLock);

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
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Core Modules</Text>
        <Button
          label="Languages & Igbo Studio"
          variant="secondary"
          onPress={() => router.push('/languages')}
        />
        <Button
          label="CS Track & Focus Timer"
          variant="secondary"
          onPress={() => router.push('/cs')}
        />
        <Button
          label="Chess Lab & 7d Habit"
          variant="secondary"
          onPress={() => router.push('/chess')}
        />
        <Button
          label="Calendar, Birthdays & Rosary"
          variant="secondary"
          onPress={() => router.push('/calendar')}
        />
        <Button
          label="Open Cardio GPS Map"
          variant="secondary"
          onPress={() => router.push('/cardio')}
        />
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>More Modules</Text>
        <Button
          label="Reading Library"
          variant="secondary"
          onPress={() => router.push('/reading')}
        />
        <Button
          label="Cognitive Drills"
          variant="secondary"
          onPress={() => router.push('/drills')}
        />
        <Button
          label="Conquest Ventures"
          variant="secondary"
          onPress={() => router.push('/conquest')}
        />
        <Button
          label="Scent Guide"
          variant="secondary"
          onPress={() => router.push('/scent')}
        />
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Alerts & Appearance</Text>
        <Button
          label="Notification & Push Settings"
          variant="secondary"
          onPress={() => router.push('/settings/notifications')}
        />
        <Button
          label="Battery & Reliability Guide"
          variant="secondary"
          onPress={() => router.push('/settings/reliability')}
        />
        <Button
          label={`Switch Theme (Current: ${mode})`}
          variant="secondary"
          onPress={() => setMode(nextTheme)}
        />
      </Card>

      <Card>
        <Text style={[styles.cardTitle, { color: tokens.textPrimary }]}>Biometric Security</Text>
        <View style={styles.toggleRow}>
          <View style={styles.toggleCopy}>
            <Text style={[styles.toggleLabel, { color: tokens.textPrimary }]}>
              App Unlock Gate
            </Text>
            <Text style={[styles.toggleSub, { color: tokens.textSecondary }]}>
              Require fingerprint or PIN when returning from background
            </Text>
          </View>
          <Switch
            value={biometricAppLockEnabled}
            onValueChange={(v) => void setBiometricAppLock(v)}
          />
        </View>
        <View style={styles.toggleRow}>
          <View style={styles.toggleCopy}>
            <Text style={[styles.toggleLabel, { color: tokens.textPrimary }]}>
              Treasury Biometric Lock
            </Text>
            <Text style={[styles.toggleSub, { color: tokens.textSecondary }]}>
              Keep financial logs gated behind biometrics (ON by default)
            </Text>
          </View>
          <Switch
            value={treasuryBiometricLockEnabled}
            onValueChange={(v) => void setTreasuryBiometricLock(v)}
          />
        </View>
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
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING[3],
    minHeight: 44,
  },
  toggleCopy: { flex: 1, gap: 2 },
  toggleLabel: { fontSize: TYPOGRAPHY.body, fontWeight: '600' },
  toggleSub: { fontSize: TYPOGRAPHY.caption },
});
