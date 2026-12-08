import React, { useEffect, useRef } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Redirect, Slot, useRouter, useSegments } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import '@/native/backgroundLocation';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useTheme } from '@/hooks/useTheme';
import { useAuthStore } from '@/state/authStore';
import { useThemeStore } from '@/state/themeStore';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';
import { useSecurityStore } from '@/state/securityStore';
import { useSyncManager } from '@/hooks/useSyncManager';
import { toggleDayChecklist } from '@/api/dashboard.api';
import { fetchNotificationSchedule } from '@/api/sync.api';
import {
  configureNotificationPresentation,
  ensureAndroidNotificationChannels,
  handleNotificationResponse,
  registerForAndroidPushToken,
  syncLocalBackupAlarms,
} from '@/native/notifications';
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
  const router = useRouter();
  const handledResponseIdsRef = useRef<Set<string>>(new Set());

  useSyncManager(isAuthenticated);

  useEffect(() => {
    void hydrateAuth();
    void hydrateTheme();
    void hydrateQueue();
    void hydrateSecurity();
    void ensureAndroidNotificationChannels();
    void configureNotificationPresentation();
  }, [hydrateAuth, hydrateQueue, hydrateSecurity, hydrateTheme]);

  useEffect(() => {
    if (!isAuthenticated) return undefined;

    void registerForAndroidPushToken().catch(() => {});
    void fetchNotificationSchedule(3)
      .then((sched) => syncLocalBackupAlarms(sched))
      .catch(() => {});

    const processResponse = (res: Notifications.NotificationResponse | null) => {
      if (!res) return;
      const reqId = res.notification?.request?.identifier || 'unknown';
      const actionKey = `${reqId}:${res.actionIdentifier}`;
      if (handledResponseIdsRef.current.has(actionKey)) return;
      handledResponseIdsRef.current.add(actionKey);

      void handleNotificationResponse(res, {
        navigate: (target) => router.push(target as never),
        markHabitDone: (item) => toggleDayChecklist(item, true),
      });
    };

    void Notifications.getLastNotificationResponseAsync()
      .then((res) => processResponse(res))
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((res) => {
      processResponse(res);
    });
    return () => {
      sub.remove();
    };
  }, [isAuthenticated, router]);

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
