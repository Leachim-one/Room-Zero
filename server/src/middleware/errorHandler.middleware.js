import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const errorHandler = (err, req, res, next) => {
  let error = err;

  // Handle Mongoose Duplicate Key Error (E11000)
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'field';
    error = ApiError.conflict(`An account with that ${field} already exists`);
  }

  // Handle Mongoose CastError (e.g. invalid ObjectId)
  if (err.name === 'CastError') {
    error = ApiError.badRequest(`Invalid resource identifier: ${err.value}`);
  }

  // Default to 500 if not an instance of ApiError
  const statusCode = error.statusCode || 500;
  const isProd500 = statusCode === 500 && env.NODE_ENV === 'production';
  const message = isProd500
    ? 'Internal Server Error'
    : error.message || 'Internal Server Error';

  if (statusCode === 500) {
    if (env.NODE_ENV === 'production') {
      console.error('Unhandled Error:', err?.name || 'Error', err?.message || '');
    } else {
      console.error('Unhandled Error:', err);
    }
  }

  res.status(statusCode).json({
    success: false,
    ...(error.code ? { code: error.code } : {}),
    ...(error.details && typeof error.details === 'object' ? error.details : {}),
    message,
    errors: isProd500 ? [] : error.errors || [],
    ...(env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
