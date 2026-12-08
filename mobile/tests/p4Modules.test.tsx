import React from 'react';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { activateKeepAwakeAsync } from 'expo-keep-awake';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { ReadingScreen } from '@/screens/ReadingScreen';
import { DrillsScreen } from '@/screens/DrillsScreen';
import { ConquestScreen } from '@/screens/ConquestScreen';
import { ScentGuideScreen } from '@/screens/ScentGuideScreen';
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

describe('Phase 3D P4 Secondary Modules', () => {
  let reqSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();
    reqSpy = jest.spyOn(apiClient, 'request').mockImplementation(async (path) => {
      if (path === '/reading/overview') {
        return {
          books: [{ id: 'book-1', title: 'Clean Architecture', author: 'Robert Martin', progressPct: 20, currentChapterIndex: 0 }],
        };
      }
      if (path === '/reading/books/book-1/chapters/0/text') {
        return { title: 'Chapter 1: What Is Design?', text: 'Software architecture matters.' };
      }
      if (path === '/drills/maths/start') {
        return { sessionId: 'ds-1', questions: [{ id: 'q1', prompt: '12 + 15 =' }] };
      }
      if (path === '/drills/maths/submit') {
        return { score: 100, correctCount: 1, totalCount: 1 };
      }
      if (path === '/conquest/overview') {
        return {
          activeExclusiveTrackId: 'tr-1',
          tracks: [
            {
              id: 'tr-1',
              name: 'Meta Ads Sprint',
              steps: [{ id: 'st-1', title: 'Audit 3 creatives', done: false }],
            },
          ],
        };
      }
      if (path.startsWith('/scent-guide/catalog')) {
        return {
          budgetCheck: { verdict: 'Within budget' },
          items: [{ slug: 'bleu-edp', name: 'Bleu EDP', brand: 'House', family: 'Woody', priceNgn: 45000 }],
        };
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

  test('ReadingScreen loads book, activates reader keep-awake, and marks chapter complete', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<ReadingScreen />);

    await waitFor(() => expect(getByText('Clean Architecture')).toBeTruthy());
    await fireEvent.press(getByTestId('open-book-book-1'));

    await waitFor(() => expect(getByText('Software architecture matters.')).toBeTruthy());
    await waitFor(() => expect(activateKeepAwakeAsync).toHaveBeenCalledWith('reading-book-view'));

    await fireEvent.press(getByTestId('reading-complete-chapter-btn'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/reading/books/book-1/chapters/0/complete', {
        method: 'POST',
        body: {},
      })
    );
  });

  test('DrillsScreen starts maths drill with keep-awake and submits answer', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<DrillsScreen />);

    await fireEvent.press(getByTestId('drill-start-btn'));
    await waitFor(() => expect(getByTestId('drill-q-q1')).toBeTruthy());
    await waitFor(() => expect(activateKeepAwakeAsync).toHaveBeenCalledWith('cognitive-drill-active'));

    await fireEvent.changeText(getByTestId('drill-q-q1'), '27');
    await fireEvent.press(getByTestId('drill-submit-btn'));
    await waitFor(() => expect(getByText(/Score: 100%/)).toBeTruthy());
  });

  test('ConquestScreen toggles step and logs daily venture effort', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<ConquestScreen />);

    await waitFor(() => expect(getByText('Audit 3 creatives')).toBeTruthy());
    await fireEvent.press(getByTestId('conquest-step-st-1'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/conquest/steps/st-1', {
        method: 'PATCH',
        body: { done: true },
      })
    );

    await fireEvent.press(getByTestId('conquest-log-btn'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith(
        '/conquest/daily-log',
        expect.objectContaining({ method: 'PUT' })
      )
    );
  });

  test('ScentGuideScreen searches catalog and adds perfume to wishlist shelf', async () => {
    const { getByText, getByTestId } = await renderWithQuery(<ScentGuideScreen />);

    await waitFor(() => expect(getByText('Bleu EDP')).toBeTruthy());
    await fireEvent.press(getByTestId('scent-shelf-bleu-edp'));
    await waitFor(() =>
      expect(reqSpy).toHaveBeenCalledWith('/scent-guide/shelf/bleu-edp', {
        method: 'PUT',
        body: { status: 'wishlist' },
      })
    );
  });
});
