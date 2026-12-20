import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { emailCodes, features } from '../config.js';
import { parse, z, text, email, mobile, pinCode, password, otp } from '../lib/validate.js';
import { HttpError, conflict, badRequest } from '../lib/errors.js';
import { sendMail, otpEmail } from '../lib/mailer.js';
import { sendSms } from '../lib/sms.js';
import { issueOtp, consumeOtp } from '../services/otp.js';
import { signSession, clearSession, requireAuth } from '../middleware/auth.js';
import { authLimiter } from '../middleware/security.js';
import { USER_COLUMNS, publicUser } from '../lib/users.js';

const router = Router();
const BCRYPT_COST = 12;
// Pre-computed hash used to keep login timing constant for unknown emails.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', BCRYPT_COST);

const dob = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.').refine((v) => {
  const d = new Date(v + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return false;
  const age = (Date.now() - d.getTime()) / (365.25 * 24 * 3600 * 1000);
  return age >= 16 && age <= 110;
}, 'You must be at least 16 years old.');

const registerSchema = z.object({
  fullName: text(2, 120),
  email,
  mobile,
  password,
  confirmPassword: z.string(),
  dateOfBirth: dob,
  address: text(5, 300),
  city: text(2, 80),
  state: text(2, 80),
  pinCode,
}).refine((d) => d.password === d.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' });

router.post('/register', authLimiter, async (req, res) => {
  const d = parse(registerSchema, req.body);
  const existing = await query(`SELECT id FROM users WHERE LOWER(email)=$1`, [d.email]);
  if (existing.rowCount) throw conflict('An account with this email already exists. Sign in instead.', 'EMAIL_TAKEN');
  const hash = await bcrypt.hash(d.password, BCRYPT_COST);
  const { rows } = await query(
    `INSERT INTO users (full_name, email, mobile, password_hash, date_of_birth, address, city, state, pin_code, email_verified)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${USER_COLUMNS}, token_version`,
    [d.fullName, d.email, d.mobile, hash, d.dateOfBirth, d.address, d.city, d.state, d.pinCode, !emailCodes],
  );
  if (!emailCodes) {
    // No email service yet: the account is usable straight away and the user is signed in.
    signSession(res, rows[0]);
    return res.status(201).json({ message: 'Account created. Welcome aboard.', email: d.email, user: publicUser(rows[0]) });
  }
  const code = await issueOtp(rows[0].id, 'email', 'verify');
  await sendMail({ to: d.email, ...otpEmail(code, 'verify') });
  res.status(201).json({ message: 'Account created. We sent a 6-digit code to your email.', email: d.email });
});

router.post('/resend-email-otp', authLimiter, async (req, res) => {
  const { email: addr } = parse(z.object({ email }), req.body);
  const { rows } = await query(`SELECT id, email_verified FROM users WHERE LOWER(email)=$1`, [addr]);
  if (rows[0] && !rows[0].email_verified) {
    const code = await issueOtp(rows[0].id, 'email', 'verify');
    await sendMail({ to: addr, ...otpEmail(code, 'verify') });
  }
  res.json({ message: 'If that account is awaiting verification, a new code is on its way.' });
});

router.post('/verify-email', authLimiter, async (req, res) => {
  const d = parse(z.object({ email, code: otp }), req.body);
  const { rows } = await query(`SELECT id, email_verified FROM users WHERE LOWER(email)=$1`, [d.email]);
  const u = rows[0];
  if (!u) throw new HttpError(400, 'The code is invalid or has expired.', 'OTP_INVALID');
  if (u.email_verified) return res.json({ message: 'Email already verified. You can sign in.' });
  await consumeOtp(u.id, 'email', 'verify', d.code);
  const upd = await query(`UPDATE users SET email_verified=TRUE, updated_at=now() WHERE id=$1 RETURNING ${USER_COLUMNS}, token_version`, [u.id]);
  signSession(res, upd.rows[0]);
  res.json({ message: 'Email verified. Welcome aboard.', user: publicUser(upd.rows[0]) });
});

router.post('/login', authLimiter, async (req, res) => {
  const d = parse(z.object({ email, password: z.string().min(1, 'Enter your password.').max(128) }), req.body);
  const { rows } = await query(`SELECT ${USER_COLUMNS}, password_hash, token_version FROM users WHERE LOWER(email)=$1`, [d.email]);
  const u = rows[0];
  const ok = await bcrypt.compare(d.password, u ? u.password_hash : DUMMY_HASH);
  if (!u || !ok) throw new HttpError(401, 'Incorrect email or password.', 'INVALID_CREDENTIALS');
  if (!u.is_active) throw new HttpError(403, 'This account has been deactivated. Contact support.', 'ACCOUNT_DISABLED');
  if (!u.email_verified) throw new HttpError(403, 'Verify your email before signing in.', 'EMAIL_NOT_VERIFIED');
  await query(`UPDATE users SET last_login_at=now() WHERE id=$1`, [u.id]);
  signSession(res, u);
  res.json({ user: publicUser(u) });
});

router.post('/logout', async (req, res) => {
  clearSession(res);
  res.json({ message: 'Signed out.' });
});

router.get('/me', async (req, res) => {
  if (!req.user) return res.json({ user: null });
  const { rows } = await query(`SELECT ${USER_COLUMNS} FROM users WHERE id=$1`, [req.user.id]);
  res.json({ user: publicUser(rows[0]) });
});

router.post('/forgot-password', authLimiter, async (req, res) => {
  const { email: addr } = parse(z.object({ email }), req.body);
  const { rows } = await query(`SELECT id, is_active FROM users WHERE LOWER(email)=$1`, [addr]);
  if (rows[0]?.is_active) {
    try {
      const code = await issueOtp(rows[0].id, 'email', 'reset');
      await sendMail({ to: addr, ...otpEmail(code, 'reset') });
    } catch (err) {
      // Cooldown errors are swallowed so the response does not reveal whether the account exists.
      if (err.code !== 'OTP_COOLDOWN') throw err;
    }
  }
  res.json({ message: 'If an account exists for that email, a reset code has been sent.' });
});

router.post('/reset-password', authLimiter, async (req, res) => {
  const d = parse(
    z.object({ email, code: otp, password, confirmPassword: z.string() })
      .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' }),
    req.body,
  );
  const { rows } = await query(`SELECT id FROM users WHERE LOWER(email)=$1 AND is_active`, [d.email]);
  if (!rows[0]) throw new HttpError(400, 'The code is invalid or has expired.', 'OTP_INVALID');
  await consumeOtp(rows[0].id, 'email', 'reset', d.code);
  const hash = await bcrypt.hash(d.password, BCRYPT_COST);
  // Bumping token_version signs out every existing session.
  await query(`UPDATE users SET password_hash=$1, token_version=token_version+1, email_verified=TRUE, updated_at=now() WHERE id=$2`, [hash, rows[0].id]);
  clearSession(res);
  res.json({ message: 'Password updated. Sign in with your new password.' });
});

router.post('/change-password', requireAuth, authLimiter, async (req, res) => {
  const d = parse(
    z.object({ currentPassword: z.string().min(1).max(128), password, confirmPassword: z.string() })
      .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match.' }),
    req.body,
  );
  const { rows } = await query(`SELECT password_hash FROM users WHERE id=$1`, [req.user.id]);
  if (!(await bcrypt.compare(d.currentPassword, rows[0].password_hash))) {
    throw badRequest('Current password is incorrect.', { currentPassword: 'Current password is incorrect.' });
  }
  const hash = await bcrypt.hash(d.password, BCRYPT_COST);
  const upd = await query(
    `UPDATE users SET password_hash=$1, token_version=token_version+1, updated_at=now() WHERE id=$2 RETURNING id, role, token_version`,
    [hash, req.user.id],
  );
  signSession(res, upd.rows[0]);
  res.json({ message: 'Password changed. Other sessions have been signed out.' });
});

router.post('/mobile-otp', requireAuth, authLimiter, async (req, res) => {
  if (!features.sms) throw new HttpError(501, 'SMS verification is not configured on this server.', 'SMS_UNAVAILABLE');
  const { rows } = await query(`SELECT mobile, mobile_verified FROM users WHERE id=$1`, [req.user.id]);
  if (rows[0].mobile_verified) return res.json({ message: 'Mobile number already verified.' });
  const code = await issueOtp(req.user.id, 'mobile', 'verify');
  await sendSms(rows[0].mobile, `Your VANTA Registry verification code is ${code}. It expires in 10 minutes.`);
  res.json({ message: 'Code sent by SMS.' });
});

router.post('/verify-mobile', requireAuth, authLimiter, async (req, res) => {
  const { code } = parse(z.object({ code: otp }), req.body);
  await consumeOtp(req.user.id, 'mobile', 'verify', code);
  await query(`UPDATE users SET mobile_verified=TRUE, updated_at=now() WHERE id=$1`, [req.user.id]);
  res.json({ message: 'Mobile number verified.' });
});

export default router;
