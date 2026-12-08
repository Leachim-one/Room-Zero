import React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { activateKeepAwakeAsync } from 'expo-keep-awake';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { LanguagesScreen } from '@/screens/LanguagesScreen';
import { CsTrackScreen } from '@/screens/CsTrackScreen';
import { ChessScreen } from '@/screens/ChessScreen';
import { CalendarScreen } from '@/screens/CalendarScreen';
import { apiClient } from '@/api/auth.api';

let activeQc: QueryClient | null = null;

function renderWithQuery(ui: React.ReactElement) {
  activeQc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={activeQc}>
      <ThemeProvider>{ui}</ThemeProvider>
    </QueryClientProvider>
  );
}

describe('Phase 3C P3 Trackers (Languages, CS Track, Chess, Calendar/Rosary)', () => {
  let reqSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    reqSpy = jest.spyOn(apiClient, 'request').mockImplementation(async (path) => {
      if (path === '/languages/igbo/stats') return { totalDrills: 12 };
      if (path === '/languages/igbo/ladder') return { levels: [{ level: 1 }] };
      if (path === '/languages/igbo/items') {
        return { items: [{ id: 'ig-1', igbo: 'Ndewo', english: 'Hello' }] };
      }
      if (path === '/languages/srs/due') {
        return { items: [{ id: 'srs-1', word: 'Bonjour', translation: 'Good morning' }] };
      }
      if (path === '/curriculum/current') {
        return {
          currentLevel: {
            id: 'lvl-1',
            title: 'Foundations',
            topics: [{ id: 'top-1', title: 'Big-O Basics', completed: false }],
          },
        };
      }
      if (path === '/cs-mentor/timer') {
        return { status: 'idle', elapsedSec: 0 };
      }
      if (path === '/cs-mentor/timer/start') {
        return { status: 'running', elapsedSec: 0 };
      }
      if (path === '/cs-mentor/threads') return { threads: [{ id: 'th-1' }] };
      if (path === '/chess/profile') {
        return {
          rating: 950,
          gamesPlayed: 20,
          puzzleRating: 1120,
          habitStatus: { playedLocalDates: ['2026-12-03', '2026-12-05', '2026-12-07'] },
        };
      }
      if (path === '/chess/games') return { games: [] };
      if (path === '/chess/leaks') return { leaks: [] };
      if (path === '/chess/puzzles/next') {
        return { puzzle: { id: 'puz-1', rating: 1150, prompt: 'White to play and win' } };
      }
      if (path.startsWith('/calendar/events?')) {
        return { events: [{ id: 'ev-1', title: 'Mom Birthday', date: '2026-12-20', category: 'birthday' }] };
      }
      if (path === '/calendar/subscriptions') {
        return { subscription: { catholicMajorFeasts: true, nigerianPublicHolidays: false } };
      }
      return { ok: true };
    });
  });

  afterEach(() => {
    cleanup();
    activeQc?.clear();
    activeQc = null;
    reqSpy.mockRestore();
  });

  test('LanguagesScreen adds Igbo phrase and grades due SRS card', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<LanguagesScreen />);

    await waitFor(() => expect(getByText('Ndewo')).toBeTruthy());
    await fireEvent.changeText(getByTestId('igbo-phrase-input'), 'Ka o di');
    await fireEvent.changeText(getByTestId('igbo-english-input'), 'Goodbye');
    await fireEvent.press(getByTestId('igbo-add-btn'));

    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/languages/igbo/items',
        expect.objectContaining({
          method: 'POST',
          idempotencyKey: expect.any(String),
        })
      )
    );

    await fireEvent.press(getByTestId('lang-tab-srs'));
    await waitFor(() => expect(getByText('Bonjour')).toBeTruthy());
    await fireEvent.press(getByTestId('srs-good-srs-1'));

    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/languages/srs/srs-1/review', {
        method: 'POST',
        body: { passed: true, quality: 4 },
      })
    );
  });

  test('CsTrackScreen starts Focus Timer with keep-awake and toggles curriculum topic', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<CsTrackScreen />);

    await waitFor(() => expect(getByText('Big-O Basics')).toBeTruthy());
    await fireEvent.press(getByTestId('cs-timer-start-btn'));

    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/cs-mentor/timer/start', expect.objectContaining({ method: 'POST' }))
    );
    await waitFor(() => expect(activateKeepAwakeAsync).toHaveBeenCalledWith('cs-focus-timer'));

    await fireEvent.press(getByTestId('cs-topic-top-1'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/curriculum/progress/top-1',
        expect.objectContaining({
          method: 'PATCH',
          body: { completed: true, itemType: 'topic', levelId: 'lvl-1' },
        })
      )
    );
  });

  test('ChessScreen marks 7d/5d habit done today and submits puzzle attempt', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<ChessScreen />);

    await waitFor(() => expect(getByText(/White to play and win/)).toBeTruthy());
    await fireEvent.press(getByTestId('chess-mark-today-btn'));

    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/day/checklist', {
        method: 'PATCH',
        body: { item: 'chess', completed: true },
        idempotencyKey: undefined,
      })
    );

    await fireEvent.press(getByTestId('chess-puzzle-solve-btn'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/chess/puzzles/puz-1/attempt', {
        method: 'POST',
        body: { solved: true, timeSpentMs: 12000 },
      })
    );
  });

  test('CalendarScreen renders Rosary of the Day, adds birthday event, and toggles observances', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<CalendarScreen />);

    await waitFor(() => expect(getByText('Rosary of the Day')).toBeTruthy());
    expect(getByText(/Mysteries/)).toBeTruthy();

    await fireEvent.changeText(getByTestId('calendar-title-input'), 'Ada Birthday');
    await fireEvent.changeText(getByTestId('calendar-date-input'), '2026-12-28');
    await fireEvent.press(getByTestId('calendar-create-btn'));

    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/calendar/events',
        expect.objectContaining({
          method: 'POST',
          idempotencyKey: expect.any(String),
        })
      )
    );

    await fireEvent(getByTestId('calendar-catholic-switch'), 'valueChange', false);
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/calendar/subscriptions', {
        method: 'PUT',
        body: { catholicMajorFeasts: false },
      })
    );
  });
});
