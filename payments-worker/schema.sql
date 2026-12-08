PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS payment_attempts (
  id TEXT PRIMARY KEY,
  firebase_uid TEXT NOT NULL,
  plan TEXT NOT NULL CHECK (plan IN ('plus', 'professional')),
  phone_number TEXT NOT NULL,
  amount_kes INTEGER NOT NULL CHECK (amount_kes > 0),
  status TEXT NOT NULL CHECK (status IN ('initiating', 'awaiting_confirmation', 'paid', 'failed')),
  merchant_request_id TEXT,
  checkout_request_id TEXT UNIQUE,
  mpesa_receipt_number TEXT UNIQUE,
  result_code INTEGER,
  result_description TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  paid_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_user_created
  ON payment_attempts(firebase_uid, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payment_attempts_checkout
  ON payment_attempts(checkout_request_id, merchant_request_id);

CREATE TABLE IF NOT EXISTS subscriptions (
  firebase_uid TEXT PRIMARY KEY,
  plan TEXT NOT NULL CHECK (plan IN ('free', 'plus', 'professional')),
  status TEXT NOT NULL CHECK (status IN ('active', 'expired', 'cancelled')),
  current_period_start INTEGER,
  current_period_end INTEGER,
  last_payment_id TEXT,
  mpesa_receipt_number TEXT,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_expiry
  ON subscriptions(status, current_period_end);
