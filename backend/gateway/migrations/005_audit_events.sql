-- Audit trail of operator actions (#158): one row per non-GET operator request.
-- Only who, when, what and the outcome; never bodies, headers, passwords, tokens or keys.
CREATE TABLE audit_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred_at     TIMESTAMPTZ NOT NULL,
  operator_id     UUID NOT NULL,
  operator_email  TEXT NOT NULL,
  method          TEXT NOT NULL,
  path            TEXT NOT NULL,
  status_code     INTEGER NOT NULL,
  trace_id        TEXT
);

CREATE INDEX audit_events_occurred_at_idx ON audit_events (occurred_at DESC);
CREATE INDEX audit_events_operator_id_idx ON audit_events (operator_id, occurred_at DESC);
