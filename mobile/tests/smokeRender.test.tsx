import React from 'react';
import { render } from '@testing-library/react-native';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { LoginScreen } from '@/screens/LoginScreen';
import { DashboardScreen } from '@/screens/DashboardScreen';

function withProviders(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('Phase 2 screen smoke renders', () => {
  test('renders LoginScreen without crashing', async () => {
    const { getByText, getByTestId } = await withProviders(<LoginScreen />);
    expect(getByText('Welcome back to Room Zero')).toBeTruthy();
    expect(getByTestId('login-submit-button')).toBeTruthy();
  });

  test('renders DashboardScreen shell with Africa/Porto-Novo date badge', async () => {
    const { getByText } = await withProviders(<DashboardScreen />);
    expect(getByText('Today Summary')).toBeTruthy();
    expect(getByText(/Africa\/Porto-Novo/)).toBeTruthy();
  });
});
