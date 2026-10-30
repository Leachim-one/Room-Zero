import { test, describe } from 'node:test';
import assert from 'node:assert';
import { ApiError } from '../src/utils/ApiError.js';

describe('ApiError Utility', () => {
  test('creates 400 Bad Request error correctly', () => {
    const error = ApiError.badRequest('Invalid payload', [{ field: 'email', message: 'Required' }]);
    assert.strictEqual(error.statusCode, 400);
    assert.strictEqual(error.message, 'Invalid payload');
    assert.strictEqual(error.errors.length, 1);
    assert.strictEqual(error.isOperational, true);
  });

  test('creates 401 Unauthorized error correctly', () => {
    const error = ApiError.unauthorized('Token expired');
    assert.strictEqual(error.statusCode, 401);
    assert.strictEqual(error.message, 'Token expired');
  });

  test('creates 403 Forbidden error correctly', () => {
    const error = ApiError.forbidden('Track locked');
    assert.strictEqual(error.statusCode, 403);
    assert.strictEqual(error.message, 'Track locked');
  });

  test('creates 404 Not Found error correctly', () => {
    const error = ApiError.notFound('User not found');
    assert.strictEqual(error.statusCode, 404);
    assert.strictEqual(error.message, 'User not found');
  });

  test('creates 409 Conflict error correctly', () => {
    const error = ApiError.conflict('Email in use');
    assert.strictEqual(error.statusCode, 409);
    assert.strictEqual(error.message, 'Email in use');
  });
});
