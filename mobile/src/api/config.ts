import Constants from 'expo-constants';

export type AppEnvironment = 'development' | 'preview' | 'production';

export function getAppEnvironment(): AppEnvironment {
  const extraEnv = Constants.expoConfig?.extra?.appEnv;
  const raw = String(process.env.APP_ENV || extraEnv || 'development').trim().toLowerCase();
  if (raw === 'production' || raw === 'preview') return raw;
  return 'development';
}

export function getApiBaseUrl(): string {
  const appEnv = getAppEnvironment();
  const raw =
    process.env.EXPO_PUBLIC_API_URL ||
    (Constants.expoConfig?.extra?.apiUrl as string | undefined) ||
    (appEnv === 'development' ? 'http://10.0.2.2:5000/api/v1' : '');
  const trimmed = String(raw).trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error(
      'EXPO_PUBLIC_API_URL is missing. Set it in mobile/.env or EAS environment config.'
    );
  }
  return trimmed;
}
