import 'dotenv/config';

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function required(name, fallbackForDev) {
  const v = env[name];
  if (v) return v;
  if (!isProd && fallbackForDev !== undefined) return fallbackForDev;
  throw new Error(`Missing required environment variable: ${name}`);
}

export const config = {
  isProd,
  port: Number(env.PORT || 4000),
  databaseUrl: required('DATABASE_URL', 'postgres://moto:moto@localhost:5432/moto'),
  databaseSsl: env.DATABASE_SSL === 'true',
  jwtSecret: required('JWT_SECRET', 'dev-only-secret-change-me-dev-only-secret'),
  jwtTtlHours: Number(env.JWT_TTL_HOURS || 12),
  cookieName: 'vanta_session',
  cookieSameSite: env.COOKIE_SAMESITE || 'lax',
  cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : isProd,
  clientOrigins: (env.CLIENT_ORIGIN || 'http://localhost:5173').split(',').map((s) => s.trim()).filter(Boolean),
  uploadDir: env.UPLOAD_DIR || new URL('../storage/uploads', import.meta.url).pathname,
  maxUploadMb: Number(env.MAX_UPLOAD_MB || 5),
  // Public catalogue media (photos, GLB models). Separate from private applicant documents.
  mediaDir: env.MEDIA_DIR || new URL('../storage/media', import.meta.url).pathname,
  maxModelMb: Number(env.MAX_MODEL_MB || 40),
  trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : isProd ? 1 : 0,
  smtp: {
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    secure: env.SMTP_SECURE === 'true',
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.MAIL_FROM || 'VANTA Registry <no-reply@localhost>',
  },
  twilio: {
    sid: env.TWILIO_ACCOUNT_SID,
    token: env.TWILIO_AUTH_TOKEN,
    from: env.TWILIO_FROM_NUMBER,
  },
  appNumberPrefix: env.APP_NUMBER_PREFIX || 'VMR',
};

export const features = {
  email: Boolean(config.smtp.host),
  sms: Boolean(config.twilio.sid && config.twilio.token && config.twilio.from),
};
