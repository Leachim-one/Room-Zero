import React, { useEffect } from 'react';
import { Redirect, Slot, useSegments } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useAuthStore } from '@/state/authStore';
import { useThemeStore } from '@/state/themeStore';
import { useOfflineQueueStore } from '@/state/offlineQueueStore';
import { ensureAndroidNotificationChannels } from '@/native/notifications';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 30_000,
    },
  },
});

function AuthNavigationGate() {
  const hydrated = useAuthStore((s) => s.hydrated);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateTheme = useThemeStore((s) => s.hydrate);
  const hydrateQueue = useOfflineQueueStore((s) => s.hydrate);
  const segments = useSegments();

  useEffect(() => {
    void hydrateAuth();
    void hydrateTheme();
    void hydrateQueue();
    void ensureAndroidNotificationChannels();
  }, [hydrateAuth, hydrateQueue, hydrateTheme]);

  if (!hydrated) {
    return null;
  }

  const inAuthGroup = segments[0] === '(auth)';
  if (!isAuthenticated && !inAuthGroup) {
    return <Redirect href="/(auth)/login" />;
  }
  if (isAuthenticated && inAuthGroup) {
    return <Redirect href="/(tabs)" />;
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
