import { asyncHandler } from '../utils/asyncHandler.js';
import {
  registerUser,
  loginUser,
  loginMobileUser,
  rotateMobileRefreshToken,
  revokeMobileSession,
  listActiveMobileSessions,
  logoutAllDevices,
  getUserProfile,
  COOKIE_OPTIONS,
} from '../services/auth.service.js';

export const register = asyncHandler(async (req, res) => {
  const { email, password, name, timezone } = req.body;
  const { user, token } = await registerUser({ email, password, name, timezone });

  res.cookie('token', token, COOKIE_OPTIONS);

  res.status(201).json({
    success: true,
    message: 'Trainee registered successfully. Welcome to Room Zero.',
    data: { user, token },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const { user, token } = await loginUser({ email, password });

  res.cookie('token', token, COOKIE_OPTIONS);

  res.status(200).json({
    success: true,
    message: 'Authentication successful.',
    data: { user, token },
  });
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie('token', COOKIE_OPTIONS);

  res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
});

export const me = asyncHandler(async (req, res) => {
  const user = await getUserProfile(req.user._id);

  res.status(200).json({
    success: true,
    data: { user },
  });
});

export const mobileLogin = asyncHandler(async (req, res) => {
  const { email, password, deviceName, platform, appVersion } = req.body;
  const result = await loginMobileUser({ email, password, deviceName, platform, appVersion });

  res.status(200).json({
    success: true,
    message: 'Mobile authentication successful.',
    data: result,
  });
});

export const mobileRefresh = asyncHandler(async (req, res) => {
  const { refreshToken, deviceName, appVersion } = req.body;
  const result = await rotateMobileRefreshToken(refreshToken, { deviceName, appVersion });

  res.status(200).json({
    success: true,
    message: 'Session refreshed.',
    data: result,
  });
});

export const mobileLogout = asyncHandler(async (req, res) => {
  const { refreshToken, pushToken } = req.body || {};
  const result = await revokeMobileSession(req.user._id, {
    sessionId: req.authSessionId || null,
    rawRefreshToken: refreshToken || null,
    pushToken: pushToken || null,
  });

  res.status(200).json({
    success: true,
    message: 'Device logged out.',
    data: result,
  });
});

export const logoutAll = asyncHandler(async (req, res) => {
  const result = await logoutAllDevices(req.user._id);
  res.clearCookie('token', COOKIE_OPTIONS);

  res.status(200).json({
    success: true,
    message: 'Logged out across all devices.',
    data: result,
  });
});

export const getSessions = asyncHandler(async (req, res) => {
  const sessions = await listActiveMobileSessions(req.user._id);
  res.status(200).json({
    success: true,
    data: { sessions },
  });
});
