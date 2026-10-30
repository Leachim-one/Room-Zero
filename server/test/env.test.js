import { test, describe } from 'node:test';
import assert from 'node:assert';
import { z } from 'zod';

describe('Environment Schema Validation', () => {
  const envSchema = z.object({
    PORT: z.coerce.number().default(5000),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long for cryptographic safety'),
    CLIENT_URL: z.string().url('CLIENT_URL must be a valid URL'),
    GROQ_API_KEY: z.string().min(1, 'GROQ_API_KEY is required'),
    GROQ_MODEL: z.string().min(1, 'GROQ_MODEL is required'),
    DEFAULT_TZ: z.string().default('Africa/Lagos'),
  });

  test('passes validation with complete configuration', () => {
    const validConfig = {
      PORT: '5000',
      NODE_ENV: 'development',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/room_zero',
      JWT_SECRET: 'this_is_a_very_secure_and_long_jwt_secret_key_32',
      CLIENT_URL: 'http://localhost:5173',
      GROQ_API_KEY: 'test-key',
      GROQ_MODEL: 'llama-3.3-70b-versatile',
      DEFAULT_TZ: 'Africa/Lagos',
    };
    const result = envSchema.safeParse(validConfig);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.data.PORT, 5000);
  });

  test('fails fast when JWT_SECRET is shorter than 32 characters', () => {
    const invalidConfig = {
      PORT: '5000',
      NODE_ENV: 'development',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/room_zero',
      JWT_SECRET: 'short_key',
      CLIENT_URL: 'http://localhost:5173',
      GROQ_API_KEY: 'test-key',
      GROQ_MODEL: 'llama-3.3-70b-versatile',
    };
    const result = envSchema.safeParse(invalidConfig);
    assert.strictEqual(result.success, false);
    const errors = result.error.format();
    assert.ok(errors.JWT_SECRET?._errors?.length > 0);
  });

  test('fails fast when CLIENT_URL is not a valid URL', () => {
    const invalidConfig = {
      MONGODB_URI: 'mongodb://127.0.0.1:27017/room_zero',
      JWT_SECRET: 'this_is_a_very_secure_and_long_jwt_secret_key_32',
      CLIENT_URL: 'not-a-valid-url',
      GROQ_API_KEY: 'test-key',
      GROQ_MODEL: 'llama-3.3-70b-versatile',
    };
    const result = envSchema.safeParse(invalidConfig);
    assert.strictEqual(result.success, false);
    const errors = result.error.format();
    assert.ok(errors.CLIENT_URL?._errors?.length > 0);
  });

  test('fails fast when MONGODB_URI is missing', () => {
    const invalidConfig = {
      JWT_SECRET: 'this_is_a_very_secure_and_long_jwt_secret_key_32',
      CLIENT_URL: 'http://localhost:5173',
      GROQ_API_KEY: 'test-key',
      GROQ_MODEL: 'llama-3.3-70b-versatile',
    };
    const result = envSchema.safeParse(invalidConfig);
    assert.strictEqual(result.success, false);
    const errors = result.error.format();
    assert.ok(errors.MONGODB_URI?._errors?.length > 0);
  });
});
