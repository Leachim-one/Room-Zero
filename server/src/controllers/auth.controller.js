import { asyncHandler } from '../utils/asyncHandler.js';
import {
  registerUser,
  loginUser,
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
