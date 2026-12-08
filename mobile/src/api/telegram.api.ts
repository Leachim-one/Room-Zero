import { apiRequest } from './auth.api';

export interface TelegramStatusResponse {
  configured?: boolean;
  tokenValid?: boolean;
  telegramEnabled?: boolean;
  chatLinked?: boolean;
  chatId?: string;
  botUsername?: string;
  mode?: string;
  lastError?: string;
  [key: string]: unknown;
}

export function fetchTelegramStatus() {
  return apiRequest<TelegramStatusResponse>('/telegram/status');
}

export function sendTestTelegram(message = 'Test ping from Room Zero Android app.') {
  return apiRequest('/telegram/test', {
    method: 'POST',
    body: { message },
  });
}
