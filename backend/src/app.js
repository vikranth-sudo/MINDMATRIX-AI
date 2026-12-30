import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import { env, isGeminiConfigured, isSupabaseConfigured } from './config/env.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { csrfProtection } from './middleware/csrf.js';
import { verifyWebhookSignature } from './middleware/webhookVerifier.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import fileRoutes from './routes/fileRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import securityRoutes from './routes/securityRoutes.js';
import { logger } from './utils/logger.js';

const app = express();

// Trust proxy when behind Render/Railway/Vercel reverse proxy
app.set('trust proxy', 1);

// Strict Security Headers (CSP, HSTS, X-Content-Type-Options, Frameguard)
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", env.frontendUrl],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    hsts: { maxAge: 31536000, includeSubDomains: true, preload: true },
    frameguard: { action: 'deny' },
    noSniff: true,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Strict CORS Policy — explicit allowlist only (never reflect arbitrary Origin)
const allowedOrigins = Array.from(
  new Set([
    ...env.frontendUrl.split(',').map((o) => o.trim()).filter(Boolean),
    ...(env.nodeEnv !== 'production' ? ['http://localhost:5173', 'http://localhost:5174'] : []),
  ])
);

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow same-origin / server-to-server requests with no Origin header
      if (!origin || allowedOrigins.includes(origin)) {
        cb(null, true);
      } else {
        logger.security('CORS_ORIGIN_BLOCKED', { origin });
        cb(new Error('Not allowed by CORS policy'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    maxAge: 600,
  })
);

app.use(cookieParser());

// Signed Webhook endpoint using raw body BEFORE JSON parser
app.post(
  '/api/webhooks/events',
  express.raw({ type: 'application/json', limit: '1mb' }),
  (req, _res, next) => {
    req.rawBody = req.body;
    next();
  },
  verifyWebhookSignature,
  (req, res) => {
    logger.info('Verified webhook event received', {
      eventId: req.headers['x-webhook-event-id'],
    });
    res.json({ success: true, received: true });
  }
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting & CSRF protection on /api
app.use('/api', apiLimiter);
app.use('/api', csrfProtection);

// Serve local uploads only in local-fallback mode
if (!isSupabaseConfigured()) {
  app.use('/uploads', express.static(path.resolve('uploads')));
}

// Root info endpoint
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'MINDMATRIX / NEXUS AI Backend API',
    status: 'running',
    health: '/api/health',
    frontendUrl: env.frontendUrl,
  });
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'MINDMATRIX AI Backend',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    integrations: {
      gemini: isGeminiConfigured() ? 'connected' : 'demo_mode_missing_api_key',
      supabase: isSupabaseConfigured() ? 'connected' : 'local_fallback_missing_credentials',
    },
  });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/security', securityRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
