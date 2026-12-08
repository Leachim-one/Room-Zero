import { apiRequest } from './auth.api';

export interface CurriculumTopic {
  id: string;
  title: string;
  completed?: boolean;
}

export interface CurriculumLevel {
  id: string;
  title?: string;
  levelNumber?: number;
  topics?: CurriculumTopic[];
}

export interface CsTimerState {
  status?: 'idle' | 'running' | 'paused';
  elapsedSec?: number;
  elapsedSeconds?: number;
  targetSec?: number;
  targetSeconds?: number;
  topicTitle?: string;
}

export function fetchCurrentCurriculum() {
  return apiRequest<{ levels?: CurriculumLevel[]; currentLevel?: CurriculumLevel }>(
    '/curriculum/current'
  );
}

export function patchCurriculumProgress(
  itemId: string,
  payload: { completed: boolean; itemType: 'topic' | 'project' | 'requirement'; levelId: string },
  idempotencyKey?: string
) {
  return apiRequest(`/curriculum/progress/${encodeURIComponent(itemId)}`, {
    method: 'PATCH',
    body: payload,
    idempotencyKey,
  });
}

export function fetchCsTimer() {
  return apiRequest<CsTimerState>('/cs-mentor/timer');
}

export function startCsTimer(payload: { topicTitle?: string; targetMin?: number } = {}) {
  return apiRequest<CsTimerState>('/cs-mentor/timer/start', {
    method: 'POST',
    body: payload,
  });
}

export function pauseCsTimer(action: 'pause' | 'resume' = 'pause') {
  return apiRequest<CsTimerState>('/cs-mentor/timer/pause', {
    method: 'POST',
    body: { action },
  });
}

export function stopCsTimer() {
  return apiRequest<CsTimerState>('/cs-mentor/timer/stop', {
    method: 'POST',
  });
}

export function fetchCsThreads() {
  return apiRequest<{ threads?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>>(
    '/cs-mentor/threads'
  );
}
