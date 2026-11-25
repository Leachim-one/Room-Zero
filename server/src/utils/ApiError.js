export class ApiError extends Error {
  constructor(statusCode, message, errors = [], isOperational = true, stack = '', extra = {}) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.isOperational = isOperational;
    if (extra && typeof extra === 'object') {
      if (extra.code) this.code = extra.code;
      if (extra.details && typeof extra.details === 'object') this.details = extra.details;
    }

    if (stack) {
      this.stack = stack;
    } else {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  static badRequest(message, errors = [], extra = {}) {
    const resolvedErrors = Array.isArray(errors) ? errors : [];
    const resolvedExtra = Array.isArray(errors) ? extra : errors || {};
    return new ApiError(400, message, resolvedErrors, true, '', resolvedExtra);
  }

  static unauthorized(message = 'Authentication required') {
    return new ApiError(401, message);
  }

  static forbidden(message = 'Access forbidden', extra = {}) {
    return new ApiError(403, message, [], true, '', extra);
  }

  static notFound(message = 'Resource not found') {
    return new ApiError(404, message);
  }

  static conflict(message = 'Resource conflict') {
    return new ApiError(409, message);
  }

  static internal(message = 'Internal server error') {
    return new ApiError(500, message, [], false);
  }
}
