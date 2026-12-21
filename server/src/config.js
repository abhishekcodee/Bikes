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
  // 'db' keeps uploads (photos, models, applicant documents) in Postgres, for hosts whose disk is wiped on restart.
  fileStorage: env.FILE_STORAGE === 'db' ? 'db' : 'disk',
  trustProxy: env.TRUST_PROXY ? Number(env.TRUST_PROXY) : isProd ? 1 : 0,
  // Brevo transactional email over HTTPS (works where outbound SMTP ports are blocked, e.g. Render free).
  brevoApiKey: env.BREVO_API_KEY,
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
  // Payments: Razorpay is enabled only when all three keys are set. Without them, rentals are paid to the host at pickup.
  razorpay: {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
  },
  rentals: {
    bookingPrefix: env.RENTAL_NUMBER_PREFIX || 'VRB',
    serviceFeePct: Number(env.RENTAL_SERVICE_FEE_PCT || 0),     // charged to the rider on top of the rental
    commissionPct: Number(env.RENTAL_COMMISSION_PCT || 0),      // platform share of the rental, deducted from host earnings
    freeCancelHours: Number(env.RENTAL_FREE_CANCEL_HOURS || 24),
    paymentWindowHours: Number(env.RENTAL_PAYMENT_WINDOW_HOURS || 12),
    leadMinutes: Number(env.RENTAL_LEAD_MINUTES || 60),
    maxDays: Number(env.RENTAL_MAX_DAYS || 30),
  },
};

export const features = {
  email: Boolean(config.brevoApiKey || config.smtp.host),
  sms: Boolean(config.twilio.sid && config.twilio.token && config.twilio.from),
  payments: Boolean(config.razorpay.keyId && config.razorpay.keySecret && config.razorpay.webhookSecret),
};

// Sign-up codes need email. A production server without SMTP opens sign-up without the code (so the site is usable),
// and codes switch back on by themselves once BREVO_API_KEY or SMTP_HOST is set. Locally, codes are printed to the console instead.
export const emailCodes = !config.isProd || features.email;
