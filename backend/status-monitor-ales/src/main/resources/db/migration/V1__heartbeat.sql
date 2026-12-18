CREATE TABLE heartbeat (
    id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ime_storitve   text        NOT NULL,
    status         text        NOT NULL CHECK (status IN ('UP', 'DOWN')),
    odzivni_cas_ms integer     NOT NULL CHECK (odzivni_cas_ms >= 0),
    prejet_ob      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX heartbeat_ime_prejet_idx ON heartbeat (ime_storitve, prejet_ob DESC);
-- Retention deletes by time only.
CREATE INDEX heartbeat_prejet_idx ON heartbeat (prejet_ob);
