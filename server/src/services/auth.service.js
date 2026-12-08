import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { MobileSession } from '../models/MobileSession.js';
import { DeviceRegistration } from '../models/DeviceRegistration.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: env.NODE_ENV === 'production' ? (env.COOKIE_SAME_SITE || 'lax') : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in milliseconds
};

function hashOpaqueToken(rawToken = '') {
  return crypto.createHash('sha256').update(String(rawToken || '')).digest('hex');
}

function generateOpaqueRefreshToken() {
  return crypto.randomBytes(48).toString('hex');
}

export const generateToken = (userId, tokenVersion = 0) => {
  return jwt.sign({ userId, tv: Number(tokenVersion) || 0 }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '7d',
  });
};

export const generateMobileAccessToken = (userId, sessionId, tokenVersion = 0, expiresInOverride = null) => {
  const ttl = expiresInOverride || env.MOBILE_ACCESS_TOKEN_TTL || '15m';
  return jwt.sign(
    {
      userId: String(userId),
      sid: String(sessionId),
      tv: Number(tokenVersion) || 0,
      type: 'mobile_access',
    },
    env.JWT_SECRET,
    {
      algorithm: 'HS256',
      expiresIn: ttl,
    }
  );
};

export const registerUser = async ({ email, password, name, timezone }) => {
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    throw ApiError.conflict('An account with this email already exists');
  }

  const salt = await bcrypt.genSalt(12);
  const hashedPassword = await bcrypt.hash(password, salt);

  const user = await User.create({
    email,
    password: hashedPassword,
    name,
    timezone: timezone || env.DEFAULT_TZ,
    signupDate: new Date(),
  });

  const token = generateToken(user._id, user.tokenVersion || 0);

  return {
    user: user.toJSON(),
    token,
  };
};

export const loginUser = async ({ email, password }) => {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const token = generateToken(user._id, user.tokenVersion || 0);

  return {
    user: user.toJSON(),
    token,
  };
};

export const getUserProfile = async (userId) => {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }
  return user.toJSON();
};

export const createMobileSession = async (
  user,
  { deviceName = 'Android Device', platform = 'android', appVersion = '', familyId = null } = {}
) => {
  const refreshToken = generateOpaqueRefreshToken();
  const refreshDays = Math.max(1, Number(env.MOBILE_REFRESH_TOKEN_DAYS || 30));
  const now = new Date();
  const refreshTokenExpiresAt = new Date(now.getTime() + refreshDays * 86400 * 1000);
  const fam = familyId || crypto.randomUUID();

  const session = await MobileSession.create({
    userId: user._id,
    familyId: fam,
    refreshTokenHash: hashOpaqueToken(refreshToken),
    deviceName: String(deviceName || 'Android Device').slice(0, 80),
    platform: ['android', 'ios', 'web'].includes(platform) ? platform : 'android',
    appVersion: String(appVersion || '').slice(0, 32),
    lastUsedAt: now,
    expiresAt: refreshTokenExpiresAt,
  });

  const accessToken = generateMobileAccessToken(user._id, session._id, user.tokenVersion || 0);
  const decoded = jwt.decode(accessToken);
  const accessTokenExpiresAt = decoded?.exp ? new Date(decoded.exp * 1000) : new Date(now.getTime() + 15 * 60000);

  return {
    sessionId: String(session._id),
    familyId: fam,
    accessToken,
    refreshToken,
    accessTokenExpiresAt,
    refreshTokenExpiresAt,
  };
};

export const loginMobileUser = async ({ email, password, deviceName, platform, appVersion }) => {
  const user = await User.findOne({ email }).select('+password');
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password');
  }
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw ApiError.unauthorized('Invalid email or password');
  }

  const sessionBundle = await createMobileSession(user, { deviceName, platform, appVersion });
  return {
    user: user.toJSON(),
    ...sessionBundle,
  };
};

export const rotateMobileRefreshToken = async (
  rawRefreshToken,
  { deviceName = null, appVersion = null } = {}
) => {
  const hash = hashOpaqueToken(rawRefreshToken);
  const existing = await MobileSession.findOne({ refreshTokenHash: hash });
  if (!existing) {
    throw ApiError.unauthorized('Invalid refresh token.');
  }

  if (existing.revokedAt) {
    // Token reuse detected -> revoke entire token family immediately for safety
    await MobileSession.updateMany(
      { userId: existing.userId, familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: new Date(), revokedReason: 'reuse_detected' } }
    );
    throw ApiError.unauthorized('Refresh token already used or revoked. Please log in again.');
  }

  if (new Date(existing.expiresAt).getTime() <= Date.now()) {
    existing.revokedAt = new Date();
    existing.revokedReason = 'expired';
    await existing.save();
    throw ApiError.unauthorized('Refresh token expired. Please log in again.');
  }

  const user = await User.findById(existing.userId);
  if (!user) {
    throw ApiError.unauthorized('User associated with this session no longer exists.');
  }

  const now = new Date();
  existing.revokedAt = now;
  existing.revokedReason = 'rotated';
  await existing.save();

  const sessionBundle = await createMobileSession(user, {
    deviceName: deviceName || existing.deviceName,
    platform: existing.platform,
    appVersion: appVersion || existing.appVersion,
    familyId: existing.familyId,
  });

  // Re-point any active DeviceRegistration tied to old sessionId
  await DeviceRegistration.updateMany(
    { userId: user._id, sessionId: existing._id },
    { $set: { sessionId: sessionBundle.sessionId, lastSeenAt: now } }
  ).catch(() => {});

  return {
    user: user.toJSON(),
    ...sessionBundle,
  };
};

export const revokeMobileSession = async (userId, { sessionId = null, rawRefreshToken = null, pushToken = null } = {}) => {
  const now = new Date();
  let revokedCount = 0;

  if (rawRefreshToken) {
    const hash = hashOpaqueToken(rawRefreshToken);
    const res = await MobileSession.updateMany(
      { userId, refreshTokenHash: hash, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: 'logout' } }
    );
    revokedCount += res.modifiedCount || 0;
  }

  if (sessionId) {
    const res = await MobileSession.updateMany(
      { _id: sessionId, userId, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: 'logout' } }
    );
    revokedCount += res.modifiedCount || 0;
  }

  if (pushToken) {
    await DeviceRegistration.deleteOne({ userId, pushToken: String(pushToken).trim() });
  } else if (sessionId) {
    await DeviceRegistration.deleteMany({ userId, sessionId });
  }

  return { revokedCount };
};

export const listActiveMobileSessions = async (userId) => {
  const docs = await MobileSession.find({
    userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  })
    .sort({ lastUsedAt: -1 })
    .lean();
  return docs.map((d) => ({
    id: String(d._id),
    familyId: d.familyId,
    deviceName: d.deviceName,
    platform: d.platform,
    appVersion: d.appVersion,
    lastUsedAt: d.lastUsedAt,
    expiresAt: d.expiresAt,
    createdAt: d.createdAt,
  }));
};

export const logoutAllDevices = async (userId) => {
  const now = new Date();
  const [userRes, sessRes, devRes] = await Promise.all([
    User.findByIdAndUpdate(userId, { $inc: { tokenVersion: 1 } }, { new: true }).select('tokenVersion'),
    MobileSession.updateMany(
      { userId, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: 'logout_all' } }
    ),
    DeviceRegistration.deleteMany({ userId }),
  ]);

  return {
    tokenVersion: userRes?.tokenVersion ?? 1,
    revokedSessions: sessRes.modifiedCount || 0,
    removedDevices: devRes.deletedCount || 0,
  };
};
