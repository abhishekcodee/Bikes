-- Uploaded media kept in the database, for hosts without a persistent disk (e.g. free Render instances).
CREATE TABLE IF NOT EXISTS media_files (
  name        VARCHAR(80) PRIMARY KEY,
  mime        VARCHAR(40) NOT NULL,
  data        BYTEA NOT NULL,
  size        INTEGER NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Private applicant documents (served only through the authorised /api/documents route).
CREATE TABLE IF NOT EXISTS document_files (
  stored_name VARCHAR(80) PRIMARY KEY,
  data        BYTEA NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
