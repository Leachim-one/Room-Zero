import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  getCapacitor,
  getPlatform,
  isAndroid,
  isIOS,
  isNative,
  storage,
  secureStorage,
  haptics,
  keepAwake,
  biometrics,
  privacyScreen,
} from '../src/platform/index.js';
import {
  getActiveApiHost,
  normalizeApiBaseUrl,
  resolveApiBaseUrl,
} from '../src/api/apiConfig.js';

describe('R1 Platform Adapters & API Config', () => {
  test('defaults cleanly to web fallbacks outside Capacitor shell', async () => {
    assert.equal(getCapacitor(), null);
    assert.equal(isNative(), false);
    assert.equal(getPlatform(), 'web');
    assert.equal(isAndroid(), false);
    assert.equal(isIOS(), false);

    // Secure storage uses in-memory storage (never localStorage) on web fallback
    await secureStorage.setAuthTokens({ accessToken: 'acc_1', refreshToken: 'ref_1' });
    const loaded = await secureStorage.getAuthTokens();
    assert.deepEqual(loaded, { accessToken: 'acc_1', refreshToken: 'ref_1' });
    await secureStorage.clearAuthTokens();
    assert.equal(await secureStorage.getAuthTokens(), null);

    // Web fallbacks never throw
    assert.equal(await storage.getItem('missing_key'), null);
    await haptics.impact('light');
    await haptics.notification('success');
    await haptics.selection();
    assert.equal(await keepAwake.release(true), undefined);
    assert.deepEqual(await biometrics.authenticate('test'), { success: true, fallback: true });
    assert.equal(await privacyScreen.enablePrivacyScreen(), false);
  });

  test('routes calls to native Capacitor plugins when window.Capacitor is mocked', async () => {
    const calls = [];
    const savedWindow = globalThis.window;
    globalThis.window = {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: {
          Preferences: {
            get: async ({ key }) => ({ value: `pref_${key}` }),
            set: async ({ key, value }) => calls.push(['pref_set', key, value]),
          },
          SecureStoragePlugin: {
            get: async ({ key }) => ({ value: `sec_${key}` }),
            set: async ({ key, value }) => calls.push(['sec_set', key, value]),
            remove: async ({ key }) => calls.push(['sec_rm', key]),
          },
          Haptics: {
            impact: async (opts) => calls.push(['haptics', opts.style]),
          },
          KeepAwake: {
            keepAwake: async () => calls.push(['awake_on']),
            allowSleep: async () => calls.push(['awake_off']),
          },
          PrivacyScreen: {
            enable: async () => calls.push(['privacy_on']),
            disable: async () => calls.push(['privacy_off']),
          },
        },
      },
      matchMedia: () => ({ matches: false }),
    };

    try {
      assert.equal(isNative(), true);
      assert.equal(getPlatform(), 'android');
      assert.equal(isAndroid(), true);
      assert.equal(await storage.getItem('k1'), 'pref_k1');
      await storage.setItem('k2', 'v2');
      await secureStorage.setSecure('tok', 'secret_val');
      assert.equal(await secureStorage.getSecure('tok'), 'sec_tok');
      await haptics.impact('medium');
      await keepAwake.acquire();
      await keepAwake.release();
      assert.equal(await privacyScreen.enablePrivacyScreen(), true);
      assert.ok(calls.some((c) => c[0] === 'sec_set' && c[1] === 'tok'));
      assert.ok(calls.some((c) => c[0] === 'haptics' && c[1] === 'MEDIUM'));
      assert.ok(calls.some((c) => c[0] === 'awake_on'));
      assert.ok(calls.some((c) => c[0] === 'privacy_on'));
    } finally {
      globalThis.window = savedWindow;
    }
  });

  test('normalizeApiBaseUrl and resolveApiBaseUrl handle missing /api/v1 and native Capacitor rules', () => {
    assert.equal(
      normalizeApiBaseUrl('https://room-zero-fx3a.onrender.com'),
      'https://room-zero-fx3a.onrender.com/api/v1'
    );
    assert.equal(
      normalizeApiBaseUrl('https://room-zero-fx3a.onrender.com/api/v1/'),
      'https://room-zero-fx3a.onrender.com/api/v1'
    );
    // Non-loopback web host ignores localhost env URL
    assert.equal(
      resolveApiBaseUrl({
        configured: 'http://localhost:5000/api/v1',
        hostname: 'room-zero-five.vercel.app',
        native: false,
      }),
      '/api/v1'
    );
    // Native prod build rejects localhost and enforces HTTPS public host
    assert.equal(
      resolveApiBaseUrl({
        configured: 'http://localhost:5000/api/v1',
        native: true,
        prod: true,
      }),
      'https://room-zero-fx3a.onrender.com/api/v1'
    );
    assert.equal(
      getActiveApiHost('https://room-zero-fx3a.onrender.com/api/v1'),
      'room-zero-fx3a.onrender.com'
    );
  });
});
