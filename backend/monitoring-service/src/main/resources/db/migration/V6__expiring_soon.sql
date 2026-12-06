-- Alarm EXPIRING_SOON (#153): isti tok porocil kot LOW_STOCK, locena verzija na (stroj, tip).
-- Obstojeci LOW_STOCK podatki ostanejo veljavni (tip dobi privzeto LOW_STOCK, prag ostane).
ALTER TABLE alert DROP CONSTRAINT alert_type_check;
ALTER TABLE alert ADD CONSTRAINT alert_type_check
    CHECK (type IN ('TEMPERATURE_HIGH', 'DOOR_OPEN', 'OFFLINE', 'LOW_STOCK', 'EXPIRING_SOON'));

ALTER TABLE alert_report_version
    ADD COLUMN type text NOT NULL DEFAULT 'LOW_STOCK'
        CHECK (type IN ('LOW_STOCK', 'EXPIRING_SOON'));
ALTER TABLE alert_report_version DROP CONSTRAINT alert_report_version_pkey;
ALTER TABLE alert_report_version ADD PRIMARY KEY (machine_id, type);

-- Reza je ali oblike LOW_STOCK (prag, brez serije in roka) ali EXPIRING_SOON (serija in rok, brez
-- praga).
ALTER TABLE alert_slot ALTER COLUMN low_stock_threshold DROP NOT NULL;
ALTER TABLE alert_slot
    ADD COLUMN batch_code  text CHECK (char_length(batch_code) BETWEEN 1 AND 64),
    ADD COLUMN expiry_date date;
ALTER TABLE alert_slot ADD CONSTRAINT alert_slot_shape_check CHECK (
    (low_stock_threshold IS NOT NULL AND batch_code IS NULL AND expiry_date IS NULL)
    OR (low_stock_threshold IS NULL AND batch_code IS NOT NULL AND expiry_date IS NOT NULL));
