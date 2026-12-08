import fs from 'node:fs';
import path from 'node:path';
import loadAppConfig from '../app.config';

describe('EAS Cloud Build Config & Android Manifest', () => {
  test('eas.json defines internal APK profiles without server secrets', () => {
    const easPath = path.resolve(__dirname, '../eas.json');
    const raw = fs.readFileSync(easPath, 'utf8');
    const parsed = JSON.parse(raw) as {
      build: Record<
        string,
        {
          distribution?: string;
          android?: { buildType?: string };
          env?: Record<string, string>;
        }
      >;
    };

    for (const profile of ['development', 'preview', 'production']) {
      const cfg = parsed.build[profile];
      expect(cfg).toBeDefined();
      expect(cfg.distribution).toBe('internal');
      expect(cfg.android?.buildType).toBe('apk');
      expect(cfg.env?.EXPO_PUBLIC_API_URL).toMatch(/^https:\/\//);

      const envKeys = Object.keys(cfg.env || {});
      for (const secretKey of [
        'TELEGRAM_BOT_TOKEN',
        'MONGODB_URI',
        'JWT_SECRET',
        'TREASURY_ENCRYPTION_KEY',
        'GROQ_API_KEY',
      ]) {
        expect(envKeys).not.toContain(secretKey);
      }
    }
  });

  test('app.config.ts exposes com.roomzero.app package, runtimeVersion, and required Android permissions', () => {
    const cfg = loadAppConfig({
      config: {},
      projectRoot: path.resolve(__dirname, '..'),
      staticConfigPath: '',
      packageJsonPath: '',
    } as Parameters<typeof loadAppConfig>[0]);
    expect(cfg.android?.package).toBe('com.roomzero.app');
    expect(cfg.runtimeVersion).toEqual({ policy: 'appVersion' });
    expect(cfg.android?.permissions).toEqual(
      expect.arrayContaining([
        'ACCESS_FINE_LOCATION',
        'ACCESS_BACKGROUND_LOCATION',
        'FOREGROUND_SERVICE',
        'FOREGROUND_SERVICE_LOCATION',
        'WAKE_LOCK',
        'POST_NOTIFICATIONS',
      ])
    );
  });
});
