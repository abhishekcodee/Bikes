-- VANTA Registry — initial schema (PostgreSQL 14+)
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name        VARCHAR(120) NOT NULL,
  email            VARCHAR(254) NOT NULL,
  mobile           VARCHAR(15)  NOT NULL,
  password_hash    TEXT NOT NULL,
  date_of_birth    DATE NOT NULL,
  address          VARCHAR(300) NOT NULL,
  city             VARCHAR(80)  NOT NULL,
  state            VARCHAR(80)  NOT NULL,
  pin_code         CHAR(6)      NOT NULL,
  role             VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  email_verified   BOOLEAN NOT NULL DEFAULT FALSE,
  mobile_verified  BOOLEAN NOT NULL DEFAULT FALSE,
  is_active        BOOLEAN NOT NULL DEFAULT TRUE,
  token_version    INTEGER NOT NULL DEFAULT 0,
  last_login_at    TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_uq ON users (LOWER(email));

CREATE TABLE otp_codes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel      VARCHAR(10) NOT NULL CHECK (channel IN ('email','mobile')),
  purpose      VARCHAR(10) NOT NULL CHECK (purpose IN ('verify','reset')),
  code_hash    TEXT NOT NULL,
  attempts     INTEGER NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ NOT NULL,
  consumed_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX otp_lookup_idx ON otp_codes (user_id, channel, purpose, created_at DESC);

CREATE TABLE motorcycle_models (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         VARCHAR(80) NOT NULL UNIQUE,
  brand        VARCHAR(60) NOT NULL,
  name         VARCHAR(80) NOT NULL,
  category     VARCHAR(40) NOT NULL,
  body_style   VARCHAR(20) NOT NULL DEFAULT 'naked' CHECK (body_style IN ('naked','sport','adventure','cruiser')),
  engine_cc    INTEGER NOT NULL CHECK (engine_cc BETWEEN 50 AND 3000),
  engine_type  VARCHAR(80),
  power        VARCHAR(40),
  torque       VARCHAR(40),
  weight       VARCHAR(40),
  fuel_type    VARCHAR(20) NOT NULL DEFAULT 'Petrol',
  tagline      VARCHAR(160),
  description  TEXT,
  colors       JSONB NOT NULL DEFAULT '[]'::jsonb,
  model_url    TEXT,
  is_featured  BOOLEAN NOT NULL DEFAULT FALSE,
  is_active    BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE applications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_no      VARCHAR(24) NOT NULL UNIQUE,
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  applicant_name      VARCHAR(120) NOT NULL,
  email               VARCHAR(254) NOT NULL,
  contact_number      VARCHAR(15)  NOT NULL,
  address             VARCHAR(300) NOT NULL,
  brand               VARCHAR(60)  NOT NULL,
  model               VARCHAR(80)  NOT NULL,
  variant             VARCHAR(80),
  manufacturing_year  SMALLINT NOT NULL,
  engine_cc           INTEGER  NOT NULL,
  fuel_type           VARCHAR(20) NOT NULL,
  colour              VARCHAR(40) NOT NULL,
  chassis_number      VARCHAR(17) NOT NULL,
  engine_number       VARCHAR(20) NOT NULL,
  registration_type   VARCHAR(20) NOT NULL CHECK (registration_type IN ('new','transfer','renewal','temporary')),
  status              VARCHAR(20) NOT NULL DEFAULT 'submitted'
                      CHECK (status IN ('submitted','under_verification','verified','approved','rejected')),
  remarks             TEXT,
  registration_number VARCHAR(20),
  decided_by          UUID REFERENCES users(id),
  decided_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX applications_user_idx ON applications (user_id, created_at DESC);
CREATE INDEX applications_status_idx ON applications (status, created_at DESC);
CREATE UNIQUE INDEX applications_chassis_active_uq ON applications (UPPER(chassis_number)) WHERE status <> 'rejected';

CREATE TABLE application_documents (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id  UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  doc_type        VARCHAR(20) NOT NULL CHECK (doc_type IN ('invoice','identity','address','photo','insurance','other')),
  original_name   VARCHAR(200) NOT NULL,
  stored_name     VARCHAR(80)  NOT NULL UNIQUE,
  mime_type       VARCHAR(40)  NOT NULL,
  size_bytes      INTEGER NOT NULL,
  verification    VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (verification IN ('pending','verified','rejected')),
  note            VARCHAR(300),
  verified_by     UUID REFERENCES users(id),
  verified_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX documents_app_idx ON application_documents (application_id);

CREATE TABLE application_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id  UUID NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  status          VARCHAR(20) NOT NULL,
  note            TEXT,
  actor_id        UUID REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX events_app_idx ON application_events (application_id, created_at);

CREATE TABLE notifications (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       VARCHAR(140) NOT NULL,
  body        TEXT NOT NULL,
  link        VARCHAR(200),
  read_at     TIMESTAMPTZ,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

CREATE TABLE site_content (
  key         VARCHAR(60) PRIMARY KEY,
  value       TEXT NOT NULL,
  updated_by  UUID REFERENCES users(id),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO site_content (key, value) VALUES
  ('hero_headline', 'RIDE BEYOND LIMITS.'),
  ('hero_subtitle', 'Register your motorcycle, upload documents and follow every step of the approval online — one secure portal from purchase invoice to registration certificate.'),
  ('announcement', ''),
  ('support_email', ''),
  ('support_phone', '');
