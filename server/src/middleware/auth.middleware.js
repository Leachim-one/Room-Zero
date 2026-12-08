import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.js';
import { MobileSession } from '../models/MobileSession.js';

export const requireAuth = async (req, res, next) => {
  try {
    let token = null;

    // Check httpOnly cookie first (primary web auth vector)
    if (req.cookies && req.cookies.token) {
      token = req.cookies.token;
    } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      // Bearer token (Android mobile app / API clients)
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      throw ApiError.unauthorized('No authentication token provided');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch (jwtErr) {
      if (jwtErr.name === 'TokenExpiredError') {
        throw ApiError.unauthorized('Session expired. Please log in again.');
      }
      throw ApiError.unauthorized('Invalid authentication token');
    }

    const user = await User.findById(decoded.userId);
    if (!user) {
      throw ApiError.unauthorized('User associated with this token no longer exists');
    }

    const currentVersion = Number(user.tokenVersion || 0);
    if (currentVersion > 0 && Number(decoded.tv || 0) !== currentVersion) {
      throw ApiError.unauthorized('Session revoked. Please log in again.');
    }

    if (decoded.sid) {
      const sess = await MobileSession.findById(decoded.sid).select('userId revokedAt expiresAt').lean();
      if (
        !sess ||
        String(sess.userId) !== String(user._id) ||
        sess.revokedAt ||
        new Date(sess.expiresAt).getTime() <= Date.now()
      ) {
        throw ApiError.unauthorized('Mobile session has been revoked or expired.');
      }
      req.authSessionId = String(sess._id);
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};
