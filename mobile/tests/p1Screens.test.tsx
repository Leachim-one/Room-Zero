import React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { activateKeepAwakeAsync } from 'expo-keep-awake';
import { OSM_ATTRIBUTION } from '@room-zero/shared';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { DashboardScreen } from '@/screens/DashboardScreen';
import { NotificationsSettingsScreen } from '@/screens/NotificationsSettingsScreen';
import { BodyForgeScreen } from '@/screens/BodyForgeScreen';
import { CardioMapScreen } from '@/screens/CardioMapScreen';
import { apiClient } from '@/api/auth.api';

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Phase 3A P1 screens', () => {
  let reqSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    reqSpy = jest.spyOn(apiClient, 'request').mockImplementation(async (path, opts) => {
      if (path === '/state') {
        return {
          state: {
            currentDay: 14,
            streak: 6,
            todayLog: {
              closed: false,
              csQuota: 2,
              topicsCompleted: ['arrays'],
              checklist: { bodyweight: false, chess: true, biology: false },
            },
          },
        };
      }
      if (path === '/state/crucible-index') {
        return {
          score: 68,
          band: 'balanced',
          bandLabel: 'Balanced',
          advice: 'Good training cadence.',
          trend: { direction: 'up', deltaPts: 4 },
        };
      }
      if (path === '/motivation/why') {
        return {
          enabled: true,
          whys: [{ title: 'Anchor', text: 'Stay consistent every day.' }],
        };
      }
      if (path === '/treasury/overview?period=month') {
        return {
          todayKey: '2026-12-08',
          savingsPolicy: { defaultCurrency: 'NGN' },
          categories: [],
          parserRules: [],
          metrics: { month: { totalIncome: 150000, totalExpense: 42000, totalInvested: 20000 } },
        };
      }
      if (path === '/day/checklist') {
        return { dayLog: { checklist: { bodyweight: true } } };
      }
      if (path === '/treasury/transactions') {
        return { transaction: { id: 'tx-1' } };
      }
      if (path === '/devices/preferences' && !opts?.method) {
        return {
          mobilePushEnabled: true,
          quietHoursStart: '22:00',
          quietHoursEnd: '06:30',
          perTypeChannel: {
            training: 'both',
            calendar: 'both',
            prayer: 'both',
            birthdays: 'both',
            motivation: 'telegram',
            chess: 'telegram',
            treasury: 'both',
            languages: 'both',
            csTrack: 'both',
          },
        };
      }
      if (path === '/devices/preferences' && opts?.method === 'PUT') {
        return {
          mobilePushEnabled: true,
          quietHoursStart: '22:00',
          quietHoursEnd: '06:30',
          perTypeChannel: {
            training: 'push',
            calendar: 'both',
            prayer: 'both',
            birthdays: 'both',
            motivation: 'telegram',
            chess: 'telegram',
            treasury: 'both',
            languages: 'both',
            csTrack: 'both',
          },
        };
      }
      if (path === '/devices') {
        return { devices: [{ id: 'dev-1', status: 'active' }] };
      }
      if (path === '/telegram/status') {
        return { chatLinked: true, botUsername: 'RoomZeroBot', chatId: '123456' };
      }
      if (path === '/bodyweight/schedule') {
        return { todayFocus: 'Push Strength' };
      }
      if (path.startsWith('/bodyweight/session/generate')) {
        return {
          muscleGroup: 'chest',
          programName: 'Body Forge Chest',
          exercises: [
            {
              exerciseKey: 'pushups',
              name: 'Diamond Push-ups',
              muscleGroup: 'chest',
              isIsometric: false,
              sets: [
                {
                  setNumber: 1,
                  targetReps: 12,
                  actualReps: 0,
                  targetHoldSec: 0,
                  actualHoldSec: 0,
                  rpe: 7,
                  completed: false,
                },
              ],
            },
          ],
        };
      }
      if (path === '/cardio/runs') {
        return opts?.method === 'POST' ? { id: 'run-1' } : [];
      }
      if (path === '/cardio/bests') {
        return { longestDistanceMeters: 5200 };
      }
      return { ok: true };
    });
  });

  afterEach(() => {
    cleanup();
    reqSpy.mockRestore();
  });

  test('DashboardScreen toggles checklist and submits Treasury Quick Log with Idempotency-Key', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<DashboardScreen />);

    await waitFor(() => expect(getByText('Stay consistent every day.')).toBeTruthy());
    expect(getByText('68/100 (Balanced)')).toBeTruthy();

    fireEvent.press(getByTestId('checklist-item-bodyweight'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/day/checklist',
        expect.objectContaining({
          method: 'PATCH',
          body: { item: 'bodyweight', completed: true },
        })
      )
    );

    fireEvent.changeText(getByTestId('dashboard-treasury-input'), 'lunch 3000');
    await waitFor(() => expect(getByText(/Preview: EXPENSE/)).toBeTruthy());

    fireEvent.press(getByTestId('dashboard-treasury-submit'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/treasury/transactions',
        expect.objectContaining({
          method: 'POST',
          idempotencyKey: expect.any(String),
        })
      )
    );
  });

  test('NotificationsSettingsScreen switches channel mode and triggers Test Push & Test Telegram', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<NotificationsSettingsScreen />);

    await waitFor(() => expect(getByText('@RoomZeroBot', { exact: false })).toBeTruthy());
    fireEvent.press(getByTestId('channel-training-push'));

    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/devices/preferences',
        expect.objectContaining({ method: 'PUT' })
      )
    );

    fireEvent.press(getByTestId('test-push-button'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/devices/test-push',
        expect.objectContaining({ method: 'POST' })
      )
    );

    fireEvent.press(getByTestId('test-telegram-button'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/telegram/test',
        expect.objectContaining({ method: 'POST' })
      )
    );
  });

  test('BodyForgeScreen enables keep-awake during active session and submits workout', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<BodyForgeScreen />);

    await waitFor(() => expect(getByText('Diamond Push-ups')).toBeTruthy());
    fireEvent.press(getByTestId('set-done-0-0'));

    await waitFor(() => expect(activateKeepAwakeAsync).toHaveBeenCalled());

    fireEvent.press(getByTestId('bf-submit-session-btn'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/bodyweight/session/submit',
        expect.objectContaining({
          method: 'POST',
          idempotencyKey: expect.any(String),
        })
      )
    );
  });

  test('CardioMapScreen renders OSM attribution, tracks GPS points, and saves run', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<CardioMapScreen />);

    expect(getByTestId('cardio-maplibre-map')).toBeTruthy();
    expect(getByText(OSM_ATTRIBUTION)).toBeTruthy();

    fireEvent.press(getByTestId('cardio-start-btn'));
    await waitFor(() => expect(getByTestId('cardio-finish-btn')).toBeTruthy());
    await waitFor(() => expect(activateKeepAwakeAsync).toHaveBeenCalled());

    await waitFor(() => {
      const distText = getByTestId('cardio-distance-value').props.children.join('');
      expect(distText).toMatch(/0\.11 km|0\.10 km/);
    });

    fireEvent.press(getByTestId('cardio-finish-btn'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/cardio/runs',
        expect.objectContaining({
          method: 'POST',
          idempotencyKey: expect.any(String),
        })
      )
    );
  });
});
