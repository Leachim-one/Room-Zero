import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ScreenContainer } from '@/components/ScreenContainer';
import { Card } from '@/components/Card';
import { Input } from '@/components/Input';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { useAuth } from '@/hooks/useAuth';
import { useTheme } from '@/hooks/useTheme';
import { getApiBaseUrl } from '@/api/config';
import { SPACING, TYPOGRAPHY } from '@/theme';

export function LoginScreen() {
  const { signIn } = useAuth();
  const { tokens } = useTheme();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  let apiPreview = 'Not configured';
  try {
    apiPreview = getApiBaseUrl();
  } catch {
    apiPreview = 'Missing EXPO_PUBLIC_API_URL';
  }

  const handleSubmit = async () => {
    setErrorText(null);
    if (!email.trim() || !password) {
      setErrorText('Enter your email and password.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
      router.replace('/(tabs)');
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Sign in failed. Please check credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.header}>
        <Badge label="ROOM ZERO ANDROID" tone="accent" />
        <Text style={[styles.title, { color: tokens.textPrimary }]}>Welcome back to Room Zero</Text>
        <Text style={[styles.subtitle, { color: tokens.textSecondary }]}>
          Sign in with your existing web account. Your data stays synced with the same Node API and MongoDB database.
        </Text>
      </View>

      <Card>
        <Input
          label="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          placeholder="you@example.com"
        />
        <Input
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="password"
          placeholder="Enter password"
        />
        {errorText ? (
          <Text style={[styles.errorText, { color: tokens.dangerText }]}>{errorText}</Text>
        ) : null}
        <Button
          testID="login-submit-button"
          label="Sign In"
          onPress={handleSubmit}
          loading={submitting}
        />
      </Card>

      <Card elevated>
        <Text style={[styles.metaTitle, { color: tokens.textSecondary }]}>Server Connection</Text>
        <Text style={[styles.metaValue, { color: tokens.textMuted }]}>{apiPreview}</Text>
      </Card>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: SPACING[2],
    paddingTop: SPACING[4],
  },
  title: {
    fontSize: TYPOGRAPHY.h1,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: TYPOGRAPHY.secondary,
    lineHeight: 20,
  },
  errorText: {
    fontSize: TYPOGRAPHY.secondary,
  },
  metaTitle: {
    fontSize: TYPOGRAPHY.caption,
    fontWeight: '600',
  },
  metaValue: {
    fontSize: TYPOGRAPHY.caption,
  },
});
