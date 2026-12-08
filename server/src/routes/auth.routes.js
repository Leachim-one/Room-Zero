import { Router } from 'express';
import { z } from 'zod';
import {
  register,
  login,
  logout,
  me,
  mobileLogin,
  mobileRefresh,
  mobileLogout,
  logoutAll,
  getSessions,
} from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.middleware.js';
import { requireAuth } from '../middleware/auth.middleware.js';
import { authLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(50),
    email: z.string().trim().email('Invalid email address').toLowerCase(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(128, 'Password must not exceed 128 characters'),
    timezone: z.string().optional(),
  }),
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Invalid email address').toLowerCase(),
    password: z
      .string()
      .min(1, 'Password is required')
      .max(128, 'Password must not exceed 128 characters'),
  }),
});

const mobileLoginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Invalid email address').toLowerCase(),
    password: z
      .string()
      .min(1, 'Password is required')
      .max(128, 'Password must not exceed 128 characters'),
    deviceName: z.string().trim().max(80).optional().default('Android Device'),
    platform: z.enum(['android', 'ios', 'web']).optional().default('android'),
    appVersion: z.string().trim().max(32).optional().default(''),
  }),
});

const mobileRefreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().trim().min(20, 'Valid refreshToken is required').max(512),
    deviceName: z.string().trim().max(80).optional(),
    appVersion: z.string().trim().max(32).optional(),
  }),
});

const mobileLogoutSchema = z.object({
  body: z
    .object({
      refreshToken: z.string().trim().max(512).optional(),
      pushToken: z.string().trim().max(512).optional(),
    })
    .optional()
    .default({}),
});

// Authentication endpoints (web cookie + mobile rotating token auth)
router.post('/register', authLimiter, validate(registerSchema), register);
router.post('/login', authLimiter, validate(loginSchema), login);
router.post('/logout', logout);
router.get('/me', requireAuth, me);

router.post('/mobile/login', authLimiter, validate(mobileLoginSchema), mobileLogin);
router.post('/mobile/refresh', authLimiter, validate(mobileRefreshSchema), mobileRefresh);
router.post('/mobile/logout', requireAuth, validate(mobileLogoutSchema), mobileLogout);
router.post('/logout-all', requireAuth, logoutAll);
router.get('/sessions', requireAuth, getSessions);

export default router;
