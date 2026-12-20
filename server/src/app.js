import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import { config } from './config.js';
import { HttpError } from './lib/errors.js';
import { loadUser, requireAuth, requireRole } from './middleware/auth.js';
import { apiLimiter, originGuard } from './middleware/security.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import applicationRoutes from './routes/applications.js';
import documentRoutes from './routes/documents.js';
import publicRoutes from './routes/public.js';
import adminRoutes from './routes/admin.js';
import { pool } from './db.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  app.get('/api/health', async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  });

  // Public catalogue media: immutable random filenames, so cache aggressively.
  app.use('/api/media', express.static(config.mediaDir, {
    fallthrough: false, immutable: true, maxAge: '365d', dotfiles: 'deny', index: false,
    setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
  }));

  app.use('/api', apiLimiter, originGuard, loadUser);
  app.use('/api', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/me', requireAuth, meRoutes);
  app.use('/api/applications', requireAuth, applicationRoutes);
  app.use('/api/documents', requireAuth, documentRoutes);
  app.use('/api/admin', requireRole('admin'), adminRoutes);

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Endpoint not found.', 'NOT_FOUND')));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof multer.MulterError) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? `Each file must be ${config.maxUploadMb} MB or smaller.`
        : err.code === 'LIMIT_UNEXPECTED_FILE' ? `Unexpected file field "${err.field}".` : 'Upload failed.';
      return res.status(400).json({ error: { code: err.code, message: msg } });
    }
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Malformed JSON body.' } });
    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: { code: err.code, message: err.message, fields: err.details } });
    }
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Something went wrong on our side. Please try again.' } });
  });

  return app;
}
