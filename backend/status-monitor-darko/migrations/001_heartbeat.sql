-- Up Migration
CREATE TABLE IF NOT EXISTS heartbeat (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ime_storitve    TEXT NOT NULL,
  status          TEXT NOT NULL CHECK (status IN ('UP', 'DOWN')),
  odzivni_cas_ms  INTEGER NOT NULL CHECK (odzivni_cas_ms >= 0),
  prejet_ob       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS heartbeat_ime_prejet_desc
  ON heartbeat (ime_storitve, prejet_ob DESC);
