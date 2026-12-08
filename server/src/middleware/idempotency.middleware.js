import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { IdempotencyRecord } from '../models/IdempotencyRecord.js';

const IDEMPOTENCY_TTL_MS = 24 * 3600 * 1000;

function extractVerifiedUserId(req) {
  if (req.user?._id) return String(req.user._id);
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.split(' ')[1]
    : null;
  const rawToken = req.cookies?.token || bearer;
  if (!rawToken) return null;
  try {
    const decoded = jwt.verify(rawToken, env.JWT_SECRET, { algorithms: ['HS256'] });
    return decoded?.userId ? String(decoded.userId) : null;
  } catch {
    return null;
  }
}

/**
 * Optional HTTP Idempotency-Key middleware for mutating POST requests.
 * Supports standard `Idempotency-Key` and `X-Offline-Idempotency-Key` headers.
 * Never alters requests that do not send an idempotency key header.
 */
export function idempotencyMiddleware(req, res, next) {
  if (req.method !== 'POST') return next();
  const rawKey = req.get('Idempotency-Key') || req.get('X-Offline-Idempotency-Key');
  const cleanKey = String(rawKey || '').trim().slice(0, 128);
  if (!cleanKey) return next();

  if (mongoose.connection.readyState !== 1) return next();

  const decodedUserId = extractVerifiedUserId(req);
  const authFingerprint = decodedUserId
    ? `u:${decodedUserId}`
    : req.cookies?.token
    ? `c:${crypto.createHash('sha256').update(String(req.cookies.token)).digest('hex').slice(0, 16)}`
    : req.headers.authorization
    ? `b:${crypto.createHash('sha256').update(String(req.headers.authorization)).digest('hex').slice(0, 16)}`
    : `ip:${req.ip || 'anon'}`;

  const rawScope = `${authFingerprint}|${req.method}|${req.baseUrl}${req.path}|${cleanKey}`;
  const scopeKey = crypto.createHash('sha256').update(rawScope).digest('hex');

  IdempotencyRecord.findOne({ scopeKey })
    .lean()
    .then((existing) => {
      if (existing && new Date(existing.expiresAt).getTime() > Date.now()) {
        res.setHeader('X-Idempotency-Replayed', 'true');
        return res.status(existing.statusCode || 200).json(existing.responseBody);
      }

      const origJson = res.json.bind(res);
      let recorded = false;
      res.json = (body) => {
        if (!recorded && res.statusCode >= 200 && res.statusCode < 300) {
          recorded = true;
          IdempotencyRecord.findOneAndUpdate(
            { scopeKey },
            {
              $setOnInsert: {
                scopeKey,
                userId: req.user?._id || decodedUserId || null,
                method: req.method,
                path: `${req.baseUrl}${req.path}`.slice(0, 240),
                statusCode: res.statusCode,
                responseBody: body,
                expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
              },
            },
            { upsert: true }
          ).catch(() => {});
        }
        return origJson(body);
      };

      return next();
    })
    .catch(() => next());
}
