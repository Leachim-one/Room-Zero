import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from cwd and from server/.env
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters long for cryptographic safety'),
  CLIENT_URL: z.string().url('CLIENT_URL must be a valid URL (e.g. http://localhost:5174)'),
  GROQ_API_KEY: z.string().min(1, 'GROQ_API_KEY is required (check Groq dashboard)'),
  GROQ_API_KEYS: z.string().optional().default(''),
  GROQ_MODEL: z.string().min(1, 'GROQ_MODEL is required (e.g. llama-3.3-70b-versatile; check Groq docs)'),
  GROQ_FAST_MODEL: z.string().optional().default(''),
  AI_GATEWAY_ENABLED: z.coerce.boolean().optional().default(true),
  OPENROUTER_API_KEY: z.string().trim().optional().default(''),
  OPENROUTER_MODEL: z.string().trim().optional().default('meta-llama/llama-3.3-70b-instruct:free'),
  CEREBRAS_API_KEY: z.string().trim().optional().default(''),
  CEREBRAS_MODEL: z.string().trim().optional().default('llama3.1-8b'),
  GEMINI_API_KEY: z.string().trim().optional().default(''),
  GEMINI_VISION_MODEL: z.string().trim().optional().default('gemini-2.5-flash'),
  DEFAULT_TZ: z.string().default('Africa/Porto-Novo'),
  UNLOCK_ALL: z.coerce.boolean().default(true),
  AUTO_SEED: z.coerce.boolean().default(true),
  ORS_API_KEY: z.string().optional().default(''),
  ORS_BASE_URL: z.string().url().optional().default('https://api.heigit.org/openrouteservice/v2'),
  OPEN_ELEVATION_URL: z.string().url().optional().default('https://api.heigit.org/openelevationservice/v0'),
  CARDIO_RATE_LIMIT_MAX: z.coerce.number().int().min(5).max(5000).optional().default(30),
  TELEGRAM_BOT_TOKEN: z.string().trim().optional().default(''),
  TELEGRAM_CHAT_ID: z.string().trim().optional().default(''),
  TELEGRAM_DRY_RUN: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? ['true', '1', 'yes', 'on'].includes(v.trim().toLowerCase())
          : Boolean(v ?? false),
      z.boolean()
    )
    .optional()
    .default(false),
  TELEGRAM_SCHEDULER_ENABLED: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? ['true', '1', 'yes', 'on'].includes(v.trim().toLowerCase())
          : Boolean(v ?? false),
      z.boolean()
    )
    .optional()
    .default(false),
  USER_NAME: z.string().trim().optional().default('Oji Michael'),
  // Optional Google PageSpeed Insights API Key for Online Opportunities site speed checks
  PAGESPEED_API_KEY: z.string().trim().optional().default(''),
  // Optional comma-separated OpenStreetMap Overpass API endpoints (tried in order)
  OVERPASS_ENDPOINTS: z
    .string()
    .trim()
    .optional()
    .default(
      'https://overpass-api.de/api/interpreter,https://ovp.dresel.systems/api-af/interpreter,https://overpass.private.coffee/api/interpreter,https://overpass.kumi.systems/api/interpreter'
    ),
  TELEGRAM_MODE: z.enum(['polling', 'webhook', 'off']).optional().default('polling'),
  TELEGRAM_WEBHOOK_SECRET: z.string().trim().optional().default(''),
  TELEGRAM_ALLOWED_USER_IDS: z.string().trim().optional().default(''),
  TELEGRAM_POLL_INTERVAL_MS: z.coerce.number().int().min(1000).max(60000).optional().default(4000),
  TREASURY_ENCRYPTION_KEY: z.string().trim().optional().default(''),
  TREASURY_ENCRYPTION_KEY_VERSION: z.string().trim().optional().default('k1'),
  TREASURY_ENCRYPTION_PREVIOUS_KEY: z.string().trim().optional().default(''),
  VAPID_PUBLIC_KEY: z.string().trim().optional().default(''),
  VAPID_PRIVATE_KEY: z.string().trim().optional().default(''),
  VAPID_SUBJECT: z.string().trim().optional().default('mailto:mentor@roomzero.local'),
  TODAYS_WHY_SHOW_TEXT_IN_APP: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? !['false', '0', 'no', 'off'].includes(v.trim().toLowerCase())
          : v === undefined
          ? true
          : Boolean(v),
      z.boolean()
    )
    .optional()
    .default(true),
  MOTIVATION_HOURLY_CAP: z.coerce.number().int().min(1).max(30).optional().default(6),
  MOTIVATION_BUTTON_DEBOUNCE_SEC: z.coerce.number().int().min(1).max(120).optional().default(8),
  MOTIVATION_SCHEDULE_ENABLED: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? ['true', '1', 'yes', 'on'].includes(v.trim().toLowerCase())
          : Boolean(v ?? false),
      z.boolean()
    )
    .optional()
    .default(false),
  MOTIVATION_SLOTS: z.string().trim().optional().default('09:30,14:30,18:30'),
  SAVINGS_COUNTS_AS_SPENDING: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? ['true', '1', 'yes', 'on'].includes(v.trim().toLowerCase())
          : Boolean(v ?? false),
      z.boolean()
    )
    .optional()
    .default(false),
  TOTALS_FOLLOW_FILTER: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? ['true', '1', 'yes', 'on'].includes(v.trim().toLowerCase())
          : Boolean(v ?? false),
      z.boolean()
    )
    .optional()
    .default(false),
  TELEGRAM_MASK_DEFAULT: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? !['false', '0', 'no', 'off'].includes(v.trim().toLowerCase())
          : v === undefined
          ? true
          : Boolean(v),
      z.boolean()
    )
    .optional()
    .default(true),
  REVEAL_SECONDS: z.coerce.number().int().min(5).max(600).optional().default(60),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).optional().default('lax'),
  MOBILE_ACCESS_TOKEN_TTL: z.string().trim().min(2).max(16).optional().default('15m'),
  MOBILE_REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(180).optional().default(30),
  EXPO_ACCESS_TOKEN: z.string().trim().optional().default(''),
  PUSH_DRY_RUN: z
    .preprocess(
      (v) =>
        typeof v === 'string'
          ? ['true', '1', 'yes', 'on'].includes(v.trim().toLowerCase())
          : Boolean(v ?? false),
      z.boolean()
    )
    .optional()
    .default(false),
  APP_BASE_URL: z
    .string()
    .trim()
    .optional()
    .default('')
    .refine((v) => !v || /^https?:\/\//i.test(v), 'APP_BASE_URL must be a valid http(s) URL'),
});

const parseEnv = () => {
  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    console.error('\n=========================================');
    console.error('❌ FATAL: Invalid Environment Configuration');
    console.error('=========================================');
    const formattedErrors = result.error.format();
    Object.entries(formattedErrors).forEach(([key, value]) => {
      if (key !== '_errors' && value?._errors?.length) {
        console.error(`- ${key}: ${value._errors.join(', ')}`);
      }
    });
    console.error('\nPlease verify your server/.env file against server/.env.example\n');
    process.exit(1);
  }

  return result.data;
};

export function assertTelegramSchedulerEnvReady(envOverrides = null) {
  const source = envOverrides || {
    TELEGRAM_SCHEDULER_ENABLED:
      process.env.TELEGRAM_SCHEDULER_ENABLED ?? env.TELEGRAM_SCHEDULER_ENABLED,
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN ?? env.TELEGRAM_BOT_TOKEN,
    DEFAULT_TZ: process.env.DEFAULT_TZ ?? env.DEFAULT_TZ,
  };
  const enabled =
    String(source.TELEGRAM_SCHEDULER_ENABLED || '').toLowerCase() === 'true' ||
    source.TELEGRAM_SCHEDULER_ENABLED === true;
  if (!enabled) return { ok: true, enabled: false };

  const token = String(source.TELEGRAM_BOT_TOKEN || '').trim();
  if (!token) {
    throw new Error(
      '[Telegram Coaching Scheduler] FATAL: TELEGRAM_SCHEDULER_ENABLED=true requires TELEGRAM_BOT_TOKEN in server/.env.'
    );
  }
  const tz = String(source.DEFAULT_TZ || '').trim();
  if (!tz) {
    throw new Error(
      '[Telegram Coaching Scheduler] FATAL: DEFAULT_TZ must be configured (e.g. Africa/Porto-Novo).'
    );
  }
  return { ok: true, enabled: true, timezone: tz };
}

export const env = parseEnv();
