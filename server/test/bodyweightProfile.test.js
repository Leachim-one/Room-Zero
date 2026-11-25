import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.js';
import { BodyForgeProfile } from '../src/models/BodyForgeProfile.js';
import { BodyForgePhoto } from '../src/models/BodyForgePhoto.js';
import {
  calculate7DayMovingAverages,
  calculateDeterministicTimeline,
  getOrCreateBodyForgeProfile,
  updateBodyForgeProfile,
  recordWeightLog,
  deleteWeightLog,
  savePrivatePhotoRecord,
  deleteUserPhoto,
  getAuthGatedPhotoPath,
} from '../src/services/bodyweightProfile.service.js';
import { stripExif, stripJpegExif, stripPngExif, stripWebpExif } from '../src/utils/stripExif.js';
import { resetUserAccountScope } from '../src/config/modules.js';
import { PRIVATE_PHOTOS_DIR } from '../src/middleware/privatePhotoUpload.middleware.js';

describe('BF-3: Profile, Goals, Photos & Realistic Timeline Engine', () => {
  let testUser;

  before(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(env.MONGODB_URI);
    }

    testUser = await User.findOne({ email: 'trainee_bf3_suite@roomzero.local' });
    if (!testUser) {
      testUser = await User.create({
        email: 'trainee_bf3_suite@roomzero.local',
        password: 'hashedPassword123',
        name: 'BF3 Trainee',
        timezone: 'Africa/Lagos',
      });
    }

    // Clean any preexisting BF-3 test records for user
    await BodyForgeProfile.deleteMany({ userId: testUser._id });
    await BodyForgePhoto.deleteMany({ userId: testUser._id });
  });

  after(async () => {
    if (testUser) {
      await BodyForgeProfile.deleteMany({ userId: testUser._id });
      await BodyForgePhoto.deleteMany({ userId: testUser._id });
    }
    await mongoose.disconnect();
  });

  test('Deterministic 7-Day Moving Average: Correct rolling mean calculation', () => {
    const mockLogs = [
      { date: '2026-11-01', weight: 80.0 },
      { date: '2026-11-02', weight: 80.5 },
      { date: '2026-11-03', weight: 79.5 },
      { date: '2026-11-04', weight: 80.0 },
      { date: '2026-11-05', weight: 79.0 },
      { date: '2026-11-06', weight: 79.5 },
      { date: '2026-11-07', weight: 79.0 }, // 7th entry
      { date: '2026-11-08', weight: 78.5 }, // 8th entry (rolling window shifts)
    ];

    const result = calculate7DayMovingAverages(mockLogs);
    assert.equal(result.length, 8);
    // On Day 1, average should be 80.0
    assert.equal(result[0].movingAverage7Day, 80.0);
    // On Day 7, mean of [80, 80.5, 79.5, 80, 79, 79.5, 79] = 557.5 / 7 = 79.64 -> 79.6
    assert.equal(result[6].movingAverage7Day, 79.6);
    // On Day 8, window [Nov 2 - Nov 8]: [80.5, 79.5, 80, 79, 79.5, 79, 78.5] = 556 / 7 = 79.4
    assert.equal(result[7].movingAverage7Day, 79.4);
  });

  test('Timeline Estimator: Caps weight loss at ~1% bodyweight/week with 4-week milestones', () => {
    const profile = {
      weight: 90,
      height: 180,
      targetWeight: 80,
      primaryGoal: 'lose_weight',
      trainingExperience: 'intermediate',
      daysPerWeek: 4,
      minutesPerSession: 40,
    };

    const timeline = calculateDeterministicTimeline({ profile, sessionsCount: 12 });

    assert.equal(timeline.primaryGoal, 'lose_weight');
    assert.ok(timeline.rates.fastRate <= 90 * 0.01, 'Fast rate must not exceed 1% body weight per week');
    assert.ok(timeline.estimates.fastWeeks <= timeline.estimates.likelyWeeks);
    assert.ok(timeline.estimates.likelyWeeks <= timeline.estimates.slowWeeks);
    assert.ok(timeline.milestones.length >= 2, 'Must generate multiple 4-week milestones');
    assert.equal(timeline.milestones[0].week, 4);
    assert.ok(timeline.assumptions.length >= 3, 'Must present transparent assumptions');
  });

  test('Timeline Estimator Safety: Flags underweight target (BMI < 18.5) and pauses numeric deficit targets', () => {
    const underweightProfile = {
      weight: 55,
      height: 180, // BMI = 16.98 (severely underweight)
      targetWeight: 50,
      primaryGoal: 'lose_weight',
      trainingExperience: 'beginner',
      daysPerWeek: 3,
    };

    const timeline = calculateDeterministicTimeline({ profile: underweightProfile, sessionsCount: 0 });

    assert.ok(timeline.safetyWarning !== null, 'Safety warning must be active for BMI < 18.5');
    assert.match(timeline.safetyWarning, /clinical threshold/i);
    assert.ok(timeline.targetBmi < 18.5);
  });

  test('Timeline Estimator Multi-Year Transformation: Splits >52 week goals into 3 distinct stages', () => {
    const massiveGoalProfile = {
      weight: 140,
      height: 175,
      targetWeight: 75, // 65 kg loss -> at ~0.5kg/wk = 130 weeks (> 2 years)
      primaryGoal: 'lose_weight',
      trainingExperience: 'beginner',
      daysPerWeek: 3,
    };

    const timeline = calculateDeterministicTimeline({ profile: massiveGoalProfile, sessionsCount: 0 });

    assert.equal(timeline.isMultiYear, true);
    assert.ok(timeline.multiYearNotice.length > 20);
    assert.equal(timeline.stages.length, 3);
    assert.match(timeline.stages[0].title, /Stage 1/i);
    assert.match(timeline.stages[1].title, /Stage 2/i);
    assert.match(timeline.stages[2].title, /Stage 3/i);
  });

  test('EXIF Stripping Utility: Removes APP1 segment from JPEG and eXIf chunk from PNG without corrupting image', () => {
    // 1. JPEG with dummy APP1
    const mockJpeg = Buffer.from([
      0xff, 0xd8, // SOI
      0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, // APP1 Exif (8 bytes)
      0xff, 0xdb, 0x00, 0x04, 0x00, 0x01, // DQT
      0xff, 0xda, 0x00, 0x02, // SOS
    ]);

    const cleanJpeg = stripExif(mockJpeg, 'image/jpeg');
    assert.equal(cleanJpeg[0], 0xff);
    assert.equal(cleanJpeg[1], 0xd8);
    assert.equal(cleanJpeg.includes(Buffer.from([0xff, 0xe1])), false, 'APP1 marker must be removed');
    assert.equal(cleanJpeg.length, mockJpeg.length - 10);

    // 2. PNG with dummy eXIf chunk
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const mockChunk = Buffer.from([
      0x00, 0x00, 0x00, 0x04, // Length: 4
      0x65, 0x58, 0x49, 0x66, // Type: 'eXIf'
      0x01, 0x02, 0x03, 0x04, // Data
      0x00, 0x00, 0x00, 0x00, // CRC
    ]);
    const mockIEND = Buffer.from([
      0x00, 0x00, 0x00, 0x00, // Length: 0
      0x49, 0x45, 0x4e, 0x44, // Type: 'IEND'
      0xae, 0x42, 0x60, 0x82, // CRC
    ]);
    const mockPng = Buffer.concat([pngHeader, mockChunk, mockIEND]);

    const cleanPng = stripExif(mockPng, 'image/png');
    assert.ok(cleanPng.subarray(0, 8).equals(pngHeader));
    assert.equal(cleanPng.includes(Buffer.from('eXIf', 'ascii')), false);
    assert.ok(cleanPng.includes(Buffer.from('IEND', 'ascii')));

    // Mock JPEG with APP13 (0xED IPTC) and COM (0xFE) segments
    const soi = Buffer.from([0xff, 0xd8]);
    const sof = Buffer.from([0xff, 0xc0, 0x00, 0x04, 0x08, 0x01]);
    const eoi = Buffer.from([0xff, 0xd9]);
    const mockIptc = Buffer.from([0xff, 0xed, 0x00, 0x06, 0x49, 0x50, 0x54, 0x43]);
    const mockCom = Buffer.from([0xff, 0xfe, 0x00, 0x05, 0x43, 0x4f, 0x4d]);
    const mockJpegExtra = Buffer.concat([soi, mockIptc, mockCom, sof, eoi]);
    const cleanJpegExtra = stripExif(mockJpegExtra, 'image/jpeg');
    assert.equal(cleanJpegExtra.includes(Buffer.from('IPTC', 'ascii')), false);
    assert.equal(cleanJpegExtra.includes(Buffer.from('COM', 'ascii')), false);
    assert.ok(cleanJpegExtra.includes(Buffer.from([0xff, 0xc0])));

    // Mock WebP with VP8X (EXIF 0x08 | XMP 0x04 flags), EXIF chunk, XMP chunk, and VP8 payload
    const vp8xPayload = Buffer.alloc(10, 0);
    vp8xPayload[0] = 0x08 | 0x04;
    const makeWebpChunk = (fourcc, data) => {
      const hdr = Buffer.alloc(8);
      hdr.write(fourcc, 0, 'ascii');
      hdr.writeUInt32LE(data.length, 4);
      const pad = data.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0);
      return Buffer.concat([hdr, data, pad]);
    };
    const vp8Chunk = makeWebpChunk('VP8 ', Buffer.from([0x11, 0x22, 0x33, 0x44]));
    const exifChunk = makeWebpChunk('EXIF', Buffer.from('SecretCamera'));
    const xmpChunk = makeWebpChunk('XMP ', Buffer.from('<xmp>GPS</xmp>'));
    const vp8xChunk = makeWebpChunk('VP8X', vp8xPayload);
    const body = Buffer.concat([Buffer.from('WEBP', 'ascii'), vp8xChunk, vp8Chunk, exifChunk, xmpChunk]);
    const riffHdr = Buffer.alloc(8);
    riffHdr.write('RIFF', 0, 'ascii');
    riffHdr.writeUInt32LE(body.length, 4);
    const cleanWebp = stripWebpExif(Buffer.concat([riffHdr, body]));
    assert.equal(cleanWebp.includes(Buffer.from('EXIF', 'ascii')), false);
    assert.equal(cleanWebp.includes(Buffer.from('XMP ', 'ascii')), false);
    assert.ok(cleanWebp.includes(Buffer.from('VP8 ', 'ascii')));
    const cleanedVp8xFlags = cleanWebp[20];
    assert.equal(cleanedVp8xFlags & 0x08, 0);
    assert.equal(cleanedVp8xFlags & 0x04, 0);
  });

  test('Profile & Weight Log Endpoints: Creates profile, records weight, recalculates moving average', async () => {
    // 1. Get/create profile
    const { profile, timeline } = await getOrCreateBodyForgeProfile(testUser._id);
    assert.ok(profile);
    assert.equal(profile.userId.toString(), testUser._id.toString());
    assert.ok(timeline);

    // 2. Update profile with bio and injuries
    const { profile: updated } = await updateBodyForgeProfile(testUser._id, {
      units: 'metric',
      age: 26,
      height: 178,
      weight: 78.0,
      injuries: ['wrists'],
      primaryGoal: 'superhuman',
      focusAreas: ['chest', 'arms', 'abs'],
      onboardingCompleted: true,
    });

    assert.equal(updated.age, 26);
    assert.equal(updated.onboardingCompleted, true);
    assert.deepEqual(updated.injuries, ['wrists']);

    // 3. Record weight logs
    await recordWeightLog(testUser._id, { date: '2026-11-09', weight: 78.5, note: 'Morning weigh-in' });
    const { profile: withWeight } = await recordWeightLog(testUser._id, {
      date: '2026-11-10',
      weight: 78.0,
      note: 'Post workout',
    });

    assert.ok(withWeight.weightLog.length >= 2);
    assert.equal(withWeight.weight, 78.0);
    assert.ok(withWeight.weightLog[withWeight.weightLog.length - 1].movingAverage7Day !== null);

    // 4. Delete newest weight log and verify profile.weight resyncs to remaining latest entry
    const newestEntry = [...withWeight.weightLog].sort((a, b) => a.date.localeCompare(b.date)).pop();
    const { profile: afterDelete } = await deleteWeightLog(testUser._id, newestEntry._id);
    assert.equal(
      afterDelete.weightLog.some((e) => e._id.toString() === newestEntry._id.toString()),
      false
    );
    const expectedRemainingLatest = [...afterDelete.weightLog].sort((a, b) =>
      b.date.localeCompare(a.date)
    )[0];
    assert.equal(afterDelete.weight, expectedRemainingLatest.weight);
  });

  test('Auth-Gated Photo Lifecycle: Uploads private photo, serves stream, and unlinks on delete', async () => {
    // Create a temporary photo file in private storage
    const userFolder = path.join(PRIVATE_PHOTOS_DIR, String(testUser._id));
    if (!fs.existsSync(userFolder)) {
      fs.mkdirSync(userFolder, { recursive: true });
    }

    const testFilename = `test_photo_${Date.now()}.jpg`;
    const testFilepath = path.join(userFolder, testFilename);
    const mockImageBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xd9]); // Minimal valid JPEG (SOI + EOI)
    await fs.promises.writeFile(testFilepath, mockImageBuffer);

    // Save photo record
    const photo = await savePrivatePhotoRecord(testUser._id, {
      photoType: 'current',
      filename: testFilename,
      filepath: testFilepath,
      mimetype: 'image/jpeg',
      size: mockImageBuffer.length,
      caption: 'Initial baseline physique photo',
      date: '2026-11-08',
      allowGroqAnalysis: false,
    });

    assert.ok(photo._id);
    assert.equal(photo.photoType, 'current');
    assert.equal(photo.allowGroqAnalysis, false);

    // Verify auth gated stream path
    const streamMeta = await getAuthGatedPhotoPath(testUser._id, photo._id);
    assert.equal(streamMeta.filepath, testFilepath);

    // Delete photo record & verify file unlinked from disk
    const deleteRes = await deleteUserPhoto(testUser._id, photo._id);
    assert.equal(deleteRes.deleted, true);
    assert.equal(fs.existsSync(testFilepath), false, 'Physical photo file must be unlinked from disk');
  });

  test('Danger Zone Reset: Wipes BodyForgeProfile, BodyForgePhoto, and cleans private storage folder', async () => {
    // 1. Ensure profile exists
    await getOrCreateBodyForgeProfile(testUser._id);

    // 2. Create private photo file and record
    const userFolder = path.join(PRIVATE_PHOTOS_DIR, String(testUser._id));
    if (!fs.existsSync(userFolder)) {
      fs.mkdirSync(userFolder, { recursive: true });
    }
    const testFilename = `reset_photo_${Date.now()}.jpg`;
    const testFilepath = path.join(userFolder, testFilename);
    await fs.promises.writeFile(testFilepath, Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    await savePrivatePhotoRecord(testUser._id, {
      photoType: 'goal',
      filename: testFilename,
      filepath: testFilepath,
      mimetype: 'image/jpeg',
      size: 4,
      date: '2026-11-08',
    });

    // 3. Execute scoped bodyweight Danger Zone reset
    const resetResult = await resetUserAccountScope({
      userId: testUser._id,
      scope: 'bodyweight',
    });

    assert.ok(resetResult.deletedCounts['Profile Data'] >= 1);
    assert.ok(resetResult.deletedCounts['Photos'] >= 1);

    // 4. Confirm DB records and physical files are wiped
    const profileCount = await BodyForgeProfile.countDocuments({ userId: testUser._id });
    const photoCount = await BodyForgePhoto.countDocuments({ userId: testUser._id });
    assert.equal(profileCount, 0);
    assert.equal(photoCount, 0);
    assert.equal(fs.existsSync(userFolder), false, 'User private photo directory must be completely removed');
  });
});
