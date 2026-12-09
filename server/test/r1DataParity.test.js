import { describe, test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import app from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';

let server;
let baseUrl = '';
const createdUserIds = [];

async function httpReq(method, pathname, { cookie, bearer, body, origin } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  if (origin) headers.Origin = origin;

  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie') || '';
  const json = await res.json().catch(() => null);
  return { status: res.status, headers: res.headers, setCookie, body: json };
}

describe('R1 Web Cookie vs Native Bearer Data Parity & Home Location', () => {
  const testEmail = `r1_parity_${Date.now()}@roomzero.test`;
  const testPassword = 'ParityCheck!2026';
  let webCookie = '';
  let mobileBearer = '';

  before(async () => {
    await mongoose.connect(env.MONGODB_URI);
    server = app.listen(0);
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const regRes = await httpReq('POST', '/api/v1/auth/register', {
      body: {
        name: 'R1 Parity User',
        email: testEmail,
        password: testPassword,
        timezone: 'Africa/Porto-Novo',
      },
    });
    assert.equal(regRes.status, 201);
    const uid = regRes.body?.data?.user?._id;
    if (uid) createdUserIds.push(new mongoose.Types.ObjectId(uid));

    const cookieMatch = regRes.setCookie.match(/token=[^;]+/);
    assert.ok(cookieMatch, 'Expected web cookie token on register');
    webCookie = cookieMatch[0];

    const flagsRes = await httpReq('PUT', '/api/v1/modules/flags', {
      cookie: webCookie,
      body: { flagKey: 'module.treasury', enabled: true },
    });
    assert.equal(flagsRes.status, 200);

    const mobRes = await httpReq('POST', '/api/v1/auth/mobile/login', {
      body: {
        email: testEmail,
        password: testPassword,
        platform: 'android',
        deviceName: 'Capacitor R1 Test',
      },
    });
    assert.equal(mobRes.status, 200);
    mobileBearer = mobRes.body?.data?.accessToken;
    assert.ok(mobileBearer, 'Expected native Bearer accessToken');
  });

  after(async () => {
    if (createdUserIds.length > 0) {
      await User.deleteMany({ _id: { $in: createdUserIds } });
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
  });

  test('1. Derived values are identical across web cookie auth and native Bearer auth', async () => {
    const endpoints = [
      '/api/v1/state',
      '/api/v1/progress/summary',
      '/api/v1/state/crucible-index',
      '/api/v1/chess/profile',
      '/api/v1/bodyweight/stats',
      '/api/v1/bodyweight/progression',
      '/api/v1/treasury/overview?period=month',
      '/api/v1/account/home-location',
    ];

    for (const ep of endpoints) {
      const webRes = await httpReq('GET', ep, { cookie: webCookie });
      const mobRes = await httpReq('GET', ep, { bearer: mobileBearer });
      assert.equal(webRes.status, 200, `${ep} web status`);
      assert.equal(mobRes.status, 200, `${ep} mobile status`);

      if (ep === '/api/v1/state') {
        assert.equal(mobRes.body.data.state.dayNumber, webRes.body.data.state.dayNumber);
        assert.deepEqual(mobRes.body.data.state.todayLog, webRes.body.data.state.todayLog);
      } else if (ep === '/api/v1/progress/summary') {
        assert.equal(mobRes.body.data.totalEvents, webRes.body.data.totalEvents);
        assert.deepEqual(mobRes.body.data.streaks, webRes.body.data.streaks);
      } else if (ep === '/api/v1/state/crucible-index') {
        assert.equal(mobRes.body.data.index.score, webRes.body.data.index.score);
        assert.deepEqual(mobRes.body.data.index.trend, webRes.body.data.index.trend);
      } else if (ep === '/api/v1/chess/profile') {
        assert.equal(mobRes.body.data.profile.rating, webRes.body.data.profile.rating);
        assert.equal(mobRes.body.data.profile.puzzleRating, webRes.body.data.profile.puzzleRating);
        assert.equal(mobRes.body.data.profile.gamesPlayed, webRes.body.data.profile.gamesPlayed);
      } else if (ep === '/api/v1/bodyweight/stats') {
        assert.equal(
          mobRes.body.data.totalSessionsCompleted,
          webRes.body.data.totalSessionsCompleted
        );
        assert.equal(mobRes.body.data.totalRepsAllTime, webRes.body.data.totalRepsAllTime);
        assert.equal(mobRes.body.data.streak, webRes.body.data.streak);
      } else if (ep === '/api/v1/bodyweight/progression') {
        assert.deepEqual(mobRes.body.data.ratingData, webRes.body.data.ratingData);
      } else if (ep === '/api/v1/treasury/overview?period=month') {
        assert.deepEqual(mobRes.body.data.metrics.month, webRes.body.data.metrics.month);
      } else if (ep === '/api/v1/account/home-location') {
        assert.deepEqual(mobRes.body.data.homeLocation, webRes.body.data.homeLocation);
      }
    }

    // Drills pressure parity
    const [drillWeb, drillMob] = await Promise.all([
      httpReq('POST', '/api/v1/drills/maths/start', { cookie: webCookie }),
      httpReq('POST', '/api/v1/drills/maths/start', { bearer: mobileBearer }),
    ]);
    assert.equal(drillWeb.status, 200);
    assert.equal(drillMob.status, 200);
    assert.equal(drillMob.body.data.timeScale, drillWeb.body.data.timeScale);
  });

  test('2. Home location GET/PUT works cleanly and Capacitor CORS origins are accepted', async () => {
    const putRes = await httpReq('PUT', '/api/v1/account/home-location', {
      bearer: mobileBearer,
      body: { city: 'Porto-Novo', lat: 6.4969, lng: 2.6289, timezone: 'Africa/Porto-Novo' },
    });
    assert.equal(putRes.status, 200);
    assert.equal(putRes.body.data.homeLocation.city, 'Porto-Novo');
    assert.equal(putRes.body.data.homeLocation.lat, 6.4969);

    const webCheck = await httpReq('GET', '/api/v1/account/home-location', { cookie: webCookie });
    assert.equal(webCheck.body.data.homeLocation.city, 'Porto-Novo');
    assert.equal(webCheck.body.data.homeLocation.isCustom, true);

    for (const origin of ['https://localhost', 'capacitor://localhost']) {
      const corsRes = await fetch(`${baseUrl}/api/v1/health`, {
        method: 'OPTIONS',
        headers: {
          Origin: origin,
          'Access-Control-Request-Method': 'GET',
        },
      });
      assert.equal(corsRes.headers.get('access-control-allow-origin'), origin);
    }
  });
});
