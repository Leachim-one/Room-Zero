import express from 'express';
import compression from 'compression';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import mongoSanitize from 'express-mongo-sanitize';
import morgan from 'morgan';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './config/env.js';
import routes from './routes/index.js';
import progressRoutes from './routes/progress.routes.js';
import { errorHandler } from './middleware/errorHandler.middleware.js';
import { apiLimiter } from './middleware/rateLimit.middleware.js';
import { ApiError } from './utils/ApiError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.resolve(__dirname, '../uploads');

const app = express();

if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    if (
      !req.secure &&
      req.headers['x-forwarded-proto'] !== 'https' &&
      req.path !== '/api/v1/health' &&
      req.path !== '/health'
    ) {
      return res.redirect(301, `https://${req.headers.host}${req.originalUrl}`);
    }
    return next();
  });
}

// Response gzip/deflate compression for API JSON & static assets (P10 Performance)
app.use(compression({ threshold: 1024, level: 6 }));

// Hardened HTTP Security Headers (P10 Security: strict CSP, Referrer-Policy, HSTS in prod, nosniff)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
        mediaSrc: ["'self'", 'blob:', 'data:'],
        connectSrc: ["'self'", 'https://generativelanguage.googleapis.com'],
        fontSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
      },
    },
  })
);

// Prevent browser/proxy caching of sensitive auth, finance, private vault, and private book payloads
app.use(['/api/v1/auth', '/api/v1/treasury', '/api/v1/motivation/vault', '/api/v1/reading'], (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  next();
});

// Serve statically uploaded user media/audio (public legacy media only; private books/audio live in private_storage/)
app.use('/uploads', express.static(uploadsDir, { maxAge: '1d' }));

// CORS Configuration - strictly CLIENT_URL + Capacitor origins in production; allows local Vite ports in development/test
const capacitorOrigins = ['https://localhost', 'capacitor://localhost', 'http://localhost'];
const allowedOrigins =
  env.NODE_ENV === 'production'
    ? [env.CLIENT_URL, ...capacitorOrigins].filter(Boolean)
    : [
        env.CLIENT_URL,
        ...capacitorOrigins,
        'http://localhost:5173',
        'http://localhost:5174',
        'http://localhost:5175',
        'http://localhost:5176',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:5174',
        'http://127.0.0.1:5175',
      ].filter(Boolean);

const vercelPreviewOriginRegex = /^https:\/\/room-zero(?:-[a-z0-9-]+)*-oji-michaels-projects\.vercel\.app$/;

app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        vercelPreviewOriginRegex.test(origin) ||
        (env.NODE_ENV !== 'production' && /^http:\/\/localhost:(517[3-9]|3000)$/.test(origin))
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Not allowed by CORS: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Offline-Idempotency-Key'],
  })
);

// Request body parsers, NoSQL operator sanitization, & cookies
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(mongoSanitize());
app.use(cookieParser());

// Redacted request logging (never logs query tokens, finance bodies, or auth headers)
if (env.NODE_ENV !== 'test') {
  app.use(morgan(':method :url :status :res[content-length] - :response-time ms'));
}

// Root health endpoint (Render / uptime monitor alias for /api/v1/health)
app.get('/health', (req, res) => {
  const dbStatus = mongoose.connection.readyState === 1 ? 'connected' : 'disconnected';
  res.status(200).json({
    success: true,
    status: 'operational',
    service: 'Room Zero API',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    database: dbStatus,
    timezone: env.DEFAULT_TZ,
    unlockAll: env.UNLOCK_ALL,
  });
});

// Global rate limiting
app.use('/api', apiLimiter);

// Mount API routes at /api/v1 and /api/progress alias for progress events
app.use('/api/progress', progressRoutes);
app.use('/api/v1', routes);

// 404 Route Handler for undefined endpoints
app.use((req, res, next) => {
  next(ApiError.notFound(`Cannot ${req.method} ${req.originalUrl}`));
});

// Centralized Error Handling Middleware
app.use(errorHandler);

export default app;
