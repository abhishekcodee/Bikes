import { rateLimit } from 'express-rate-limit';
import { config } from '../config.js';
import { forbidden } from '../lib/errors.js';

const json429 = (message) => ({ error: { code: 'RATE_LIMITED', message } });

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 600,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: json429('Too many requests. Please slow down.'),
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: json429('Too many attempts. Try again in a few minutes.'),
});

export const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: json429('Too many tracking lookups. Wait a minute and try again.'),
});

/**
 * CSRF defence for cookie-authenticated requests: state-changing requests must come from
 * an allowed Origin (or same-origin, which browsers signal via Sec-Fetch-Site).
 */
export function originGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  const site = req.get('sec-fetch-site');
  if (site === 'same-origin') return next();
  if (origin && config.clientOrigins.includes(origin)) return next();
  // Non-browser clients (curl, server-to-server) send neither header.
  if (!origin && !site) return next();
  next(forbidden('Request origin not allowed.'));
}
