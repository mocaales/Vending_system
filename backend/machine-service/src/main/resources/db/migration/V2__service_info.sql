-- Reason and planned end of a service (issue #154). Both are set only while status is SERVICE.

ALTER TABLE machines
    ADD COLUMN status_reason VARCHAR(200),
    ADD COLUMN service_until TIMESTAMPTZ,
    ADD CONSTRAINT machines_service_info_check CHECK (
        status = 'SERVICE' OR (status_reason IS NULL AND service_until IS NULL));
