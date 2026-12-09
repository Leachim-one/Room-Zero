import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  isExpoPushToken,
  partitionPushDevices,
  buildFcmV1Payload,
  getFcmAccessToken,
  sendMobilePushForUser,
} from '../src/services/pushNotification.service.js';
import { DeviceRegistration } from '../src/models/DeviceRegistration.js';
import { PushDeliveryLog } from '../src/models/PushDeliveryLog.js';
import { CsNotificationSetting } from '../src/models/CsNotificationSetting.js';
import { TreasuryChatState } from '../src/modules/treasury/TreasuryChatState.model.js';

test('isExpoPushToken & partitionPushDevices split Expo vs Capacitor FCM tokens cleanly', () => {
  assert.equal(isExpoPushToken('ExponentPushToken[abc123]'), true);
  assert.equal(isExpoPushToken('ExpoPushToken[xyz]'), true);
  assert.equal(isExpoPushToken('dF9qL2...native_fcm_token'), false);

  const devices = [
    { _id: '1', pushToken: 'ExponentPushToken[expo1]', provider: 'expo' },
    { _id: '2', pushToken: 'fcm_device_token_1', provider: 'fcm' },
    { _id: '3', pushToken: 'fcm_device_token_2' },
  ];
  const { expo, fcm } = partitionPushDevices(devices);
  assert.equal(expo.length, 1);
  assert.equal(fcm.length, 2);
});

test('buildFcmV1Payload enforces Android channel_id, high priority, and deepLinkPath', () => {
  const payload = buildFcmV1Payload({
    token: 'tok-fcm-1',
    title: 'Training Due',
    body: 'Body Forge session ready',
    channelId: 'training',
    deepLinkPath: '/bodyweight',
    source: 'body_forge',
    typeKey: 'training',
  });
  assert.equal(payload.message.token, 'tok-fcm-1');
  assert.equal(payload.message.android.notification.channel_id, 'training');
  assert.equal(payload.message.android.priority, 'high');
  assert.equal(payload.message.data.deepLinkPath, '/bodyweight');
});

test('getFcmAccessToken signs RS256 assertion dynamically and fetches OAuth2 token cleanly', async () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, body: opts?.body });
    return {
      ok: true,
      status: 200,
      async json() {
        return { access_token: 'mock_google_oauth_token' };
      },
    };
  };

  const token = await getFcmAccessToken({
    serviceAccount: {
      project_id: 'room-zero-test',
      client_email: 'firebase-admin@room-zero-test.iam.gserviceaccount.com',
      private_key: privateKey,
    },
    fetchImpl: mockFetch,
  });

  assert.equal(token, 'mock_google_oauth_token');
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.includes('oauth2.googleapis.com/token'));
  assert.ok(String(calls[0].body).includes('assertion='));
});

test('sendMobilePushForUser dispatches FCM v1 with Treasury redaction and marks UNREGISTERED stale', async () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });

  const prevJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
    project_id: 'room-zero-test',
    client_email: 'firebase-admin@room-zero-test.iam.gserviceaccount.com',
    private_key: privateKey,
  });

  const userId = new mongoose.Types.ObjectId();
  const origSetting = CsNotificationSetting.findOne;
  const origChat = TreasuryChatState.findOne;
  const origLogCreate = PushDeliveryLog.create;
  const origLogUpdate = PushDeliveryLog.updateOne;
  const origDevFind = DeviceRegistration.find;
  const origDevBulk = DeviceRegistration.bulkWrite;

  const bulkOps = [];
  const sentBodies = [];

  CsNotificationSetting.findOne = () => ({ lean: async () => ({ channels: { mobilePush: { enabled: true } } }) });
  TreasuryChatState.findOne = () => ({ select: () => ({ lean: async () => ({ maskedTelegramAmounts: true }) }) });
  PushDeliveryLog.create = async () => ({ _id: new mongoose.Types.ObjectId() });
  PushDeliveryLog.updateOne = async () => ({ modifiedCount: 1 });
  DeviceRegistration.find = () => ({
    lean: async () => [
      { _id: 'dev_ok', pushToken: 'fcm_good_tok', provider: 'fcm', status: 'active' },
      { _id: 'dev_stale', pushToken: 'fcm_dead_tok', provider: 'fcm', status: 'active' },
    ],
  });
  DeviceRegistration.bulkWrite = async (ops) => {
    bulkOps.push(...ops);
    return { modifiedCount: ops.length };
  };

  let fcmCallCount = 0;
  const mockFetch = async (url, opts) => {
    if (url.includes('oauth2.googleapis.com/token')) {
      return { ok: true, status: 200, async json() { return { access_token: 'mock_oauth' }; } };
    }
    fcmCallCount += 1;
    const parsedBody = JSON.parse(opts.body);
    sentBodies.push(parsedBody);
    if (parsedBody.message.token === 'fcm_dead_tok') {
      return {
        ok: false,
        status: 404,
        async json() {
          return { error: { status: 'UNREGISTERED' } };
        },
      };
    }
    return { ok: true, status: 200, async json() { return { name: 'projects/room-zero-test/messages/1' }; } };
  };

  try {
    const result = await sendMobilePushForUser(userId, {
      source: 'treasury',
      title: 'Treasury Alert',
      text: 'Spent ₦25,000 today on lunch',
      deepLinkPath: '/treasury',
      dedupeKey: 'test-fcm-redaction-1',
      bypassQuietHours: true,
      fetchImpl: mockFetch,
    });

    assert.equal(result.ok, true);
    assert.equal(result.sentCount, 1);
    assert.equal(result.invalidTokenCount, 1);
    assert.equal(fcmCallCount, 2);
    assert.equal(sentBodies[0].message.notification.body.includes('25,000'), false);
    assert.equal(bulkOps.length, 1);
    assert.equal(bulkOps[0].updateOne.filter._id, 'dev_stale');
    assert.equal(bulkOps[0].updateOne.update.$set.status, 'invalid');
  } finally {
    if (prevJson === undefined) delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    else process.env.FIREBASE_SERVICE_ACCOUNT_JSON = prevJson;
    CsNotificationSetting.findOne = origSetting;
    TreasuryChatState.findOne = origChat;
    PushDeliveryLog.create = origLogCreate;
    PushDeliveryLog.updateOne = origLogUpdate;
    DeviceRegistration.find = origDevFind;
    DeviceRegistration.bulkWrite = origDevBulk;
  }
});
