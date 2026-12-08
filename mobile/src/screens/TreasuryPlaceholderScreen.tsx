import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { parseEntry, formatCurrencyAmount } from '@room-zero/shared';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Input } from '@/components/Input';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { useTheme } from '@/hooks/useTheme';
import { authenticateWithBiometrics } from '@/native/biometrics';
import { useSecurityStore } from '@/state/securityStore';
import { SPACING, TYPOGRAPHY } from '@/theme';

export function TreasuryPlaceholderScreen() {
  const { tokens } = useTheme();
  const treasuryLockEnabled = useSecurityStore((s) => s.treasuryBiometricLockEnabled);
  const [unlocked, setUnlocked] = useState(!treasuryLockEnabled);
  const [quickInput, setQuickInput] = useState('lunch 2500');
  const [bioError, setBioError] = useState<string | null>(null);

  const parsed = parseEntry(quickInput);

  const handleUnlock = async () => {
    setBioError(null);
    const res = await authenticateWithBiometrics('Unlock Room Zero Treasury');
    if (res.success) {
      setUnlocked(true);
    } else {
      setBioError(res.error || 'Authentication required.');
    }
  };

  if (!unlocked) {
    return (
      <ScreenContainer>
        <View style={styles.header}>
          <Badge label="Biometric Gate Protected" tone="warning" />
          <Text style={[styles.title, { color: tokens.textPrimary }]}>Treasury Locked</Text>
          <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
            Treasury stays protected by device biometrics or PIN by default.
          </Text>
        </View>
        <Card>
          {bioError ? <Text style={{ color: tokens.dangerText }}>{bioError}</Text> : null}
          <Button label="Unlock Treasury" onPress={handleUnlock} />
        </Card>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label="Shared Parser Connected" tone="success" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Treasury Quick Log</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Uses the exact same parser rules as the web app and Node backend.
        </Text>
      </View>

      <Card>
        <Input
          label="Quick Entry Preview"
          value={quickInput}
          onChangeText={setQuickInput}
          placeholder="e.g. lunch 2500 or +150000 salary"
        />
        <Text style={[styles.preview, { color: tokens.textPrimary }]}>
          Detected: {parsed.kind.toUpperCase()} | {parsed.category} |{' '}
          {formatCurrencyAmount(parsed.amount || 0, { currency: parsed.currency })}
        </Text>
        <Button label="Lock Treasury" variant="secondary" onPress={() => setUnlocked(false)} />
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: { gap: SPACING[2] },
  title: { fontSize: TYPOGRAPHY.h1, fontWeight: '700' },
  subtitle: { fontSize: TYPOGRAPHY.secondary, lineHeight: 20 },
  preview: { fontSize: TYPOGRAPHY.secondary, fontWeight: '600' },
});
