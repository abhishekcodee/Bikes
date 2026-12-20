import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db.js';
import { unauthorized, forbidden } from '../lib/errors.js';

export function signSession(res, user) {
  const token = jwt.sign({ sub: user.id, tv: user.token_version, role: user.role }, config.jwtSecret, {
    expiresIn: `${config.jwtTtlHours}h`,
  });
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSameSite,
    maxAge: config.jwtTtlHours * 3600 * 1000,
    path: '/',
  });
}

export function clearSession(res) {
  res.clearCookie(config.cookieName, { httpOnly: true, secure: config.cookieSecure, sameSite: config.cookieSameSite, path: '/' });
}

/** Loads the signed-in user (if any) onto req.user. Never throws. */
export async function loadUser(req, _res, next) {
  const token = req.cookies?.[config.cookieName];
  if (!token) return next();
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const { rows } = await query(
      `SELECT id, full_name, email, role, token_version, is_active, email_verified FROM users WHERE id=$1`,
      [payload.sub],
    );
    const u = rows[0];
    if (u && u.is_active && u.token_version === payload.tv) req.user = u;
  } catch {
    /* invalid or expired token: treat as signed out */
  }
  next();
}

export function requireAuth(req, _res, next) {
  if (!req.user) return next(unauthorized());
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(unauthorized());
    if (!roles.includes(req.user.role)) return next(forbidden());
    next();
  };
}
