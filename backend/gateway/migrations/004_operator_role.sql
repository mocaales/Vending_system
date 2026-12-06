CREATE TYPE operator_role AS ENUM ('ADMIN', 'VIEWER');

-- Existing accounts keep full access; anything inserted later without an explicit role is read-only.
ALTER TABLE operators ADD COLUMN role operator_role NOT NULL DEFAULT 'ADMIN';
ALTER TABLE operators ALTER COLUMN role SET DEFAULT 'VIEWER';
