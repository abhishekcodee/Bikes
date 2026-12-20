-- Bike rentals: hosts list bikes, riders book them, payments/refunds are tracked per booking.
-- Amounts are whole Indian rupees (INTEGER); the gateway receives paise (x100).
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- A user becomes a host by creating a host profile (first listing).
CREATE TABLE host_profiles (
  user_id        UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name   VARCHAR(80)  NOT NULL,
  provider_type  VARCHAR(12)  NOT NULL DEFAULT 'individual' CHECK (provider_type IN ('individual','business')),
  about          VARCHAR(600),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE rental_bikes (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  model_id            UUID REFERENCES motorcycle_models(id) ON DELETE SET NULL,   -- optional link to the catalogue
  application_id      UUID REFERENCES applications(id) ON DELETE SET NULL,        -- optional approved VANTA registration
  brand               VARCHAR(60)  NOT NULL,
  model               VARCHAR(80)  NOT NULL,
  year                SMALLINT     NOT NULL CHECK (year BETWEEN 1980 AND 2100),
  category            VARCHAR(12)  NOT NULL CHECK (category IN ('sports','cruiser','adventure','scooter','commuter')),
  engine_cc           INTEGER      NOT NULL CHECK (engine_cc BETWEEN 50 AND 3000),
  fuel_type           VARCHAR(20)  NOT NULL DEFAULT 'Petrol',
  transmission        VARCHAR(12)  NOT NULL DEFAULT 'manual' CHECK (transmission IN ('manual','automatic')),
  power               VARCHAR(40),
  mileage_kmpl        NUMERIC(5,1),
  odometer_km         INTEGER CHECK (odometer_km >= 0),
  helmets_included    SMALLINT NOT NULL DEFAULT 1 CHECK (helmets_included BETWEEN 0 AND 2),
  features            JSONB NOT NULL DEFAULT '[]'::jsonb,
  description         TEXT,
  registration_number VARCHAR(16) NOT NULL,                                        -- shown to admin, and to the rider once confirmed
  city                VARCHAR(80)  NOT NULL,
  area                VARCHAR(120) NOT NULL,
  pickup_address      VARCHAR(300) NOT NULL,                                       -- shown to the rider once confirmed
  pin_code            CHAR(6)      NOT NULL,
  price_hour          INTEGER NOT NULL CHECK (price_hour > 0),
  price_day           INTEGER NOT NULL CHECK (price_day > 0),
  price_week          INTEGER NOT NULL CHECK (price_week > 0),
  deposit             INTEGER NOT NULL CHECK (deposit >= 0),
  km_limit_day        INTEGER CHECK (km_limit_day > 0),                            -- NULL = unlimited
  extra_km_charge     INTEGER CHECK (extra_km_charge >= 0),
  min_hours           SMALLINT NOT NULL DEFAULT 4 CHECK (min_hours BETWEEN 1 AND 72),
  available_from      DATE NOT NULL DEFAULT CURRENT_DATE,
  available_until     DATE,
  status              VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  is_paused           BOOLEAN NOT NULL DEFAULT FALSE,
  admin_remarks       VARCHAR(500),
  reviewed_by         UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at         TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (available_until IS NULL OR available_until >= available_from)
);
CREATE INDEX rental_bikes_owner_idx ON rental_bikes (owner_id);
CREATE INDEX rental_bikes_search_idx ON rental_bikes (status, is_paused, LOWER(city));

CREATE TABLE rental_bike_images (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bike_id     UUID NOT NULL REFERENCES rental_bikes(id) ON DELETE CASCADE,
  url         TEXT NOT NULL,
  sort_order  SMALLINT NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rental_bike_images_idx ON rental_bike_images (bike_id, sort_order);

-- Periods the host has blocked (service, personal use...).
CREATE TABLE rental_blackouts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bike_id     UUID NOT NULL REFERENCES rental_bikes(id) ON DELETE CASCADE,
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ NOT NULL,
  reason      VARCHAR(120),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX rental_blackouts_idx ON rental_blackouts USING gist (bike_id, tstzrange(starts_at, ends_at));

-- requested → accepted (awaiting online payment) → confirmed → active → completed
--          ↘ rejected / cancelled / expired
CREATE TABLE rental_bookings (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_no        VARCHAR(24) NOT NULL UNIQUE,
  bike_id           UUID NOT NULL REFERENCES rental_bikes(id) ON DELETE RESTRICT,
  customer_id       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  owner_id          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  starts_at         TIMESTAMPTZ NOT NULL,
  ends_at           TIMESTAMPTZ NOT NULL,
  status            VARCHAR(10) NOT NULL DEFAULT 'requested'
                    CHECK (status IN ('requested','accepted','confirmed','active','completed','rejected','cancelled','expired')),
  payment_mode      VARCHAR(10) CHECK (payment_mode IN ('online','at_pickup')),     -- fixed when the host accepts
  -- price snapshot at request time
  billed_hours      INTEGER NOT NULL,
  rental_amount     INTEGER NOT NULL,
  service_fee       INTEGER NOT NULL DEFAULT 0,
  deposit           INTEGER NOT NULL,
  total_amount      INTEGER NOT NULL,                                                -- rental + fee + deposit
  commission        INTEGER NOT NULL DEFAULT 0,                                      -- platform share of rental_amount
  pricing           JSONB NOT NULL,                                                  -- breakdown lines
  licence_number    VARCHAR(20) NOT NULL,
  customer_note     VARCHAR(500),
  host_note         VARCHAR(500),
  deposit_deduction INTEGER NOT NULL DEFAULT 0 CHECK (deposit_deduction >= 0),
  deduction_reason  VARCHAR(300),
  payment_due_at    TIMESTAMPTZ,
  accepted_at       TIMESTAMPTZ,
  confirmed_at      TIMESTAMPTZ,
  started_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  cancelled_at      TIMESTAMPTZ,
  cancelled_by      UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK (deposit_deduction <= deposit),
  -- The database itself refuses two holding bookings for the same bike at overlapping times.
  CONSTRAINT rental_no_double_booking EXCLUDE USING gist (bike_id WITH =, tstzrange(starts_at, ends_at) WITH &&)
    WHERE (status IN ('accepted','confirmed','active'))
);
CREATE INDEX rental_bookings_customer_idx ON rental_bookings (customer_id, starts_at DESC);
CREATE INDEX rental_bookings_owner_idx ON rental_bookings (owner_id, starts_at DESC);
CREATE INDEX rental_bookings_bike_idx ON rental_bookings (bike_id, status);

CREATE TABLE rental_booking_events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id  UUID NOT NULL REFERENCES rental_bookings(id) ON DELETE CASCADE,
  status      VARCHAR(10),
  note        VARCHAR(500),
  actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rental_booking_events_idx ON rental_booking_events (booking_id, created_at);

-- One row per payment attempt (gateway order) or per offline collection recorded by the host.
CREATE TABLE rental_payments (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id           UUID NOT NULL REFERENCES rental_bookings(id) ON DELETE RESTRICT,
  provider             VARCHAR(12) NOT NULL CHECK (provider IN ('razorpay','offline')),
  provider_order_id    VARCHAR(64) UNIQUE,
  provider_payment_id  VARCHAR(64) UNIQUE,
  amount               INTEGER NOT NULL CHECK (amount > 0),
  currency             CHAR(3) NOT NULL DEFAULT 'INR',
  status               VARCHAR(10) NOT NULL DEFAULT 'created' CHECK (status IN ('created','paid','failed')),
  method               VARCHAR(30),
  recorded_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  paid_at              TIMESTAMPTZ,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rental_payments_booking_idx ON rental_payments (booking_id);

CREATE TABLE rental_refunds (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id          UUID NOT NULL REFERENCES rental_bookings(id) ON DELETE RESTRICT,
  payment_id          UUID NOT NULL REFERENCES rental_payments(id) ON DELETE RESTRICT,
  amount              INTEGER NOT NULL CHECK (amount > 0),
  reason              VARCHAR(12) NOT NULL CHECK (reason IN ('cancellation','deposit','dispute','admin')),
  note                VARCHAR(300),
  provider_refund_id  VARCHAR(64) UNIQUE,
  status              VARCHAR(10) NOT NULL CHECK (status IN ('pending','processed','failed','recorded')),
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rental_refunds_booking_idx ON rental_refunds (booking_id);

CREATE TABLE rental_disputes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id   UUID NOT NULL REFERENCES rental_bookings(id) ON DELETE CASCADE,
  raised_by    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject      VARCHAR(120) NOT NULL,
  message      VARCHAR(2000) NOT NULL,
  status       VARCHAR(10) NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','resolved','rejected')),
  resolution   VARCHAR(1000),
  resolved_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  resolved_at  TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX rental_disputes_status_idx ON rental_disputes (status, created_at DESC);
