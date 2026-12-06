-- Eskalacija nepotrjenih alarmov (#147). Prag escalation_minutes je neobvezen (NULL = izklopljeno,
-- sicer 5-1440 minut). Ko aktiven nepotrjen alarm preseze prag, opravilo nastavi alert.escalated_at
-- in v isti transakciji zapise eno vrstico outboxa vrste ESCALATION; alarm tako dobi najvec eno
-- eskalacijsko e-posto. Vrstica OPEN ostane kot je bila (stanje obvestila v alert.notification_*
-- se kopira samo iz nje). Delnji indeks pokriva iskanje kandidatov za eskalacijo.
ALTER TABLE threshold
    ADD COLUMN escalation_minutes integer CHECK (escalation_minutes BETWEEN 5 AND 1440);

ALTER TABLE alert ADD COLUMN escalated_at timestamptz;

ALTER TABLE notification
    ADD COLUMN kind text NOT NULL DEFAULT 'OPEN' CHECK (kind IN ('OPEN', 'ESCALATION'));
ALTER TABLE notification DROP CONSTRAINT notification_alert_id_key;
ALTER TABLE notification ADD CONSTRAINT notification_alert_kind_key UNIQUE (alert_id, kind);

CREATE INDEX alert_escalation_idx ON alert (opened_at)
    WHERE status = 'ACTIVE' AND acknowledged_at IS NULL AND escalated_at IS NULL;
