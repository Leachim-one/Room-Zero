import { apiRequest } from './auth.api';

export interface IgboItem {
  _id?: string;
  id?: string;
  igbo: string;
  english: string;
  level?: string;
  type?: string;
}

export interface SrsCardItem {
  _id?: string;
  id?: string;
  word?: string;
  phrase?: string;
  translation?: string;
  meaning?: string;
  language?: string;
}

export function fetchIgboStats() {
  return apiRequest<Record<string, unknown>>('/languages/igbo/stats');
}

export function fetchIgboLadder() {
  return apiRequest<{ levels?: Array<Record<string, unknown>> }>('/languages/igbo/ladder');
}

export function fetchIgboItems() {
  return apiRequest<{ items?: IgboItem[] } | IgboItem[]>('/languages/igbo/items');
}

export function addIgboItem(
  payload: { igbo: string; english: string; level?: string; type?: string },
  idempotencyKey?: string
) {
  return apiRequest('/languages/igbo/items', {
    method: 'POST',
    body: { level: 'A1', type: 'phrase', ...payload },
    idempotencyKey,
  });
}

export function fetchFrenchWords(q = '') {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest<{ words?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>>(
    `/languages/french/words${qs}`
  );
}

export function fetchEnglishWords(q = '') {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return apiRequest<{ words?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>>(
    `/languages/english/words${qs}`
  );
}

export function fetchDueSrsQueue() {
  return apiRequest<{ items?: SrsCardItem[]; due?: SrsCardItem[] }>('/languages/srs/due');
}

export function gradeSrsCard(id: string, quality: 1 | 4 | 5) {
  return apiRequest(`/languages/srs/${encodeURIComponent(id)}/review`, {
    method: 'POST',
    body: { passed: quality >= 3, quality },
  });
}
