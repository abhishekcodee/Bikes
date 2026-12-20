import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { query } from '../db.js';
import { HttpError } from '../lib/errors.js';

const TTL_MIN = 10;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_S = 60;

export async function issueOtp(userId, channel, purpose) {
  const { rows } = await query(
    `SELECT created_at FROM otp_codes WHERE user_id=$1 AND channel=$2 AND purpose=$3 ORDER BY created_at DESC LIMIT 1`,
    [userId, channel, purpose],
  );
  if (rows[0] && Date.now() - new Date(rows[0].created_at).getTime() < RESEND_COOLDOWN_S * 1000) {
    throw new HttpError(429, 'Please wait a minute before requesting another code.', 'OTP_COOLDOWN');
  }
  const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
  const hash = await bcrypt.hash(code, 8);
  // Invalidate earlier unused codes for the same purpose.
  await query(`UPDATE otp_codes SET consumed_at=now() WHERE user_id=$1 AND channel=$2 AND purpose=$3 AND consumed_at IS NULL`, [userId, channel, purpose]);
  await query(
    `INSERT INTO otp_codes (user_id, channel, purpose, code_hash, expires_at) VALUES ($1,$2,$3,$4, now() + interval '${TTL_MIN} minutes')`,
    [userId, channel, purpose, hash],
  );
  return code;
}

export async function consumeOtp(userId, channel, purpose, code) {
  const { rows } = await query(
    `SELECT id, code_hash, attempts, expires_at FROM otp_codes
     WHERE user_id=$1 AND channel=$2 AND purpose=$3 AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [userId, channel, purpose],
  );
  const row = rows[0];
  const invalid = new HttpError(400, 'The code is invalid or has expired.', 'OTP_INVALID');
  if (!row || new Date(row.expires_at) < new Date()) throw invalid;
  if (row.attempts >= MAX_ATTEMPTS) {
    await query(`UPDATE otp_codes SET consumed_at=now() WHERE id=$1`, [row.id]);
    throw new HttpError(400, 'Too many incorrect attempts. Request a new code.', 'OTP_LOCKED');
  }
  const ok = await bcrypt.compare(code, row.code_hash);
  if (!ok) {
    await query(`UPDATE otp_codes SET attempts=attempts+1 WHERE id=$1`, [row.id]);
    throw invalid;
  }
  await query(`UPDATE otp_codes SET consumed_at=now() WHERE id=$1`, [row.id]);
}
