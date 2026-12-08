import React, { useEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Redirect, Slot, useSegments } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/state/authStore';
import { useThemeStore } from '@/state/themeStore';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';
import { useSecurityStore } from '@/state/securityStore';
import { ensureAndroidNotificationChannels } from '@/native/notifications';
import { authenticateWithBiometrics } from '@/native/biometrics';
import { Card } from '@/components/Card';
import { Button } from '@/components/Button';
import { Badge } from '@/components/Badge';
import { SPACING, TYPOGRAPHY } from '@/theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 30_000,
    },
  },
});

function BiometricLockOverlay({ onUnlock }: { onUnlock: () => void }) {
  const { tokens } = useTheme();
  return (
    <View style={[styles.lockOverlay, { backgroundColor: tokens.bgCanvas }]}>
      <Card>
        <Badge label="App Locked" tone="warning" />
        <Text style={[styles.lockTitle, { color: tokens.textPrimary }]}>Unlock Room Zero</Text>
        <Text style={[styles.lockBody, { color: tokens.textSecondary }]}>
          Verify with your fingerprint or device PIN to resume your session.
        </Text>
        <Button label="Unlock Now" onPress={onUnlock} />
      </Card>
    </View>
  );
}

function AuthNavigationGate() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateTheme = useThemeStore((s) => s.hydrate);
  const hydrateQueue = useOfflineQueueStore((s) => s.hydrate);
  const hydrateSecurity = useSecurityStore((s) => s.hydrate);
  const securityHydrated = useSecurityStore((s) => s.hydrated);
  const biometricAppLockEnabled = useSecurityStore((s) => s.biometricAppLockEnabled);
  const appLocked = useSecurityStore((s) => s.appLocked);
  const setAppLocked = useSecurityStore((s) => s.setAppLocked);
  const segments = useSegments();

  useEffect(() => {
    void hydrateAuth();
    void hydrateTheme();
    void hydrateQueue();
    void hydrateSecurity();
    void ensureAndroidNotificationChannels();
  }, [hydrateAuth, hydrateQueue, hydrateSecurity, hydrateTheme]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' && biometricAppLockEnabled && isAuthenticated) {
        setAppLocked(true);
      }
    });
    return () => sub.remove();
  }, [biometricAppLockEnabled, isAuthenticated, setAppLocked]);

  const handleBiometricUnlock = async () => {
    const res = await authenticateWithBiometrics('Unlock Room Zero');
    if (res.success) {
      setAppLocked(false);
    }
  };

  if (!hydrated || !securityHydrated) {
    return null;
  }

  const inAuthGroup = segments[0] === '(auth)';
  if (!isAuthenticated && !inAuthGroup) {
    return <Redirect href="/(auth)/login" />;
  }
  if (isAuthenticated && inAuthGroup) {
    return <Redirect href="/(tabs)" />;
  }
  if (isAuthenticated && biometricAppLockEnabled && appLocked) {
    return <BiometricLockOverlay onUnlock={() => void handleBiometricUnlock()} />;
  }

  return <Slot />;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthNavigationGate />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  lockOverlay: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING[6],
  },
  lockTitle: {
    fontSize: TYPOGRAPHY.h2,
    fontWeight: '700',
  },
  lockBody: {
    fontSize: TYPOGRAPHY.secondary,
    lineHeight: 20,
  },
});
