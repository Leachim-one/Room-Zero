import { apiRequest } from './auth.api';

export type DrillTrack = 'maths' | 'working_memory' | 'logic' | 'processing_speed';

export interface ReadingBookSummary {
  _id?: string;
  id?: string;
  title: string;
  author?: string;
  currentChapterIndex?: number;
  progressPct?: number;
  chapters?: Array<{ index?: number; title?: string }>;
}

export interface DrillQuestionItem {
  id: string;
  prompt?: string;
  question?: string;
}

export interface DrillStartResponse {
  sessionId: string;
  track?: string;
  questions: DrillQuestionItem[];
}

export interface ConquestStepItem {
  _id?: string;
  id?: string;
  title: string;
  done?: boolean;
  done_at?: string | null;
}

export interface ConquestTrackSummary {
  id?: string;
  _id?: string;
  name?: string;
  title?: string;
  steps?: ConquestStepItem[];
}

export interface ScentCatalogItem {
  slug: string;
  name: string;
  brand?: string;
  family?: string;
  priceNgn?: number;
  shelfStatus?: string;
}

export function fetchReadingOverview() {
  return apiRequest<{ books?: ReadingBookSummary[] }>('/reading/overview');
}

export function fetchChapterText(bookId: string, chapterIndex: number) {
  return apiRequest<{ text?: string; title?: string; content?: string }>(
    `/reading/books/${encodeURIComponent(bookId)}/chapters/${chapterIndex}/text`
  );
}

export function completeReadingChapter(bookId: string, chapterIndex: number) {
  return apiRequest(
    `/reading/books/${encodeURIComponent(bookId)}/chapters/${chapterIndex}/complete`,
    { method: 'POST', body: {} }
  );
}

export function startCognitiveDrill(track: DrillTrack) {
  return apiRequest<DrillStartResponse>(`/drills/${encodeURIComponent(track)}/start`, {
    method: 'POST',
    body: {},
  });
}

export function submitCognitiveDrill(
  track: DrillTrack,
  sessionId: string,
  answers: Array<{ id: string; answer: string }>
) {
  return apiRequest<{ score?: number; passed?: boolean; correctCount?: number; totalCount?: number }>(
    `/drills/${encodeURIComponent(track)}/submit`,
    {
      method: 'POST',
      body: { sessionId, answers },
    }
  );
}

export function fetchConquestOverview() {
  return apiRequest<{
    activeTrack?: ConquestTrackSummary;
    activeExclusiveTrackId?: string | null;
    tracks?: ConquestTrackSummary[];
    steps?: ConquestStepItem[];
    todayPanel?: {
      stepsDueToday?: ConquestStepItem[];
      dmsSentToday?: number;
      dmGoal?: number;
    };
  }>('/conquest/overview');
}

export function toggleConquestStep(stepId: string, done: boolean) {
  return apiRequest(`/conquest/steps/${encodeURIComponent(stepId)}`, {
    method: 'PATCH',
    body: { done },
  });
}

export function logConquestDaily(
  payload: { track_id?: string; hours?: number; incrementMessages?: number },
  idempotencyKey?: string
) {
  return apiRequest('/conquest/daily-log', {
    method: 'PUT',
    body: payload,
    idempotencyKey,
  });
}

export function fetchScentCatalog(q = '') {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest<{
    items?: ScentCatalogItem[];
    budgetCheck?: { verdict?: string; remainingNgn?: number };
  }>(`/scent-guide/catalog${qs}`);
}

export function toggleScentShelf(slug: string, status: 'wishlist' | 'owned' | 'tested' = 'wishlist') {
  return apiRequest(`/scent-guide/shelf/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    body: { status },
  });
}
