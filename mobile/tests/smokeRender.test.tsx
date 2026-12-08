import React from 'react';
import { render } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { LoginScreen } from '@/screens/LoginScreen';
import { DashboardScreen } from '@/screens/DashboardScreen';

function withProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Phase 2 & 3A screen smoke renders', () => {
  test('renders LoginScreen without crashing', async () => {
    const { getByText, getByTestId } = await withProviders(<LoginScreen />);
    expect(getByText('Welcome back to Room Zero')).toBeTruthy();
    expect(getByTestId('login-submit-button')).toBeTruthy();
  });

  test('renders DashboardScreen with Today Why and Crucible Pressure cards', async () => {
    const { getByText } = await withProviders(<DashboardScreen />);
    expect(getByText("Today's Why")).toBeTruthy();
    expect(getByText('Crucible Pressure')).toBeTruthy();
    expect(getByText(/Africa\/Porto-Novo/)).toBeTruthy();
  });
});
