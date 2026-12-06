DO $app_role$
DECLARE
    app_role     text := current_setting('app_role.name', true);
    app_password text := current_setting('app_role.password', true);
    app_schema   text := current_schema();
    owner_role   text := current_user;
BEGIN
    IF coalesce(app_role, '') = '' OR coalesce(app_password, '') = '' THEN
        RAISE EXCEPTION 'runtime database role and its password must be set';
    END IF;
    IF app_role = owner_role OR app_role LIKE 'pg\_%' THEN
        RAISE EXCEPTION 'runtime database role % must differ from the migration role', app_role;
    END IF;

    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = app_role) THEN
        BEGIN
            EXECUTE format('CREATE ROLE %I LOGIN PASSWORD %L', app_role, app_password);
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'cannot create runtime database role %', app_role;
        END;
    ELSE
        -- A role created by hand must not bring more than this script grants.
        IF EXISTS (SELECT FROM pg_roles r
                   WHERE r.rolname = app_role
                     AND (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb
                          OR r.rolreplication OR r.rolbypassrls))
           OR EXISTS (SELECT FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member
                      WHERE r.rolname = app_role) THEN
            RAISE EXCEPTION 'runtime database role % must not have role attributes or memberships',
                app_role;
        END IF;
        BEGIN
            EXECUTE format('ALTER ROLE %I LOGIN PASSWORD %L', app_role, app_password);
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'cannot update runtime database role %', app_role;
        END;
    END IF;

    -- Database and schema: connect and use, never create (also not temporary tables).
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), app_role);
    EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
    EXECUTE format('REVOKE CREATE ON SCHEMA %I FROM PUBLIC', app_schema);
    EXECUTE format('REVOKE CREATE ON SCHEMA %I FROM %I', app_schema, app_role);
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', app_schema, app_role);

    -- Existing tables and sequences: exactly row access (REVOKE ALL first drops TRUNCATE and others).
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', app_schema, app_role);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO %I',
        app_schema, app_role);
    EXECUTE format('REVOKE ALL ON TABLE %I.flyway_schema_history FROM %I', app_schema, app_role);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', app_schema, app_role);
    EXECUTE format('GRANT USAGE ON ALL SEQUENCES IN SCHEMA %I TO %I', app_schema, app_role);

    -- Tables and sequences the migration role creates later get the same access.
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I'
        || ' GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', owner_role, app_schema, app_role);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I'
        || ' GRANT USAGE ON SEQUENCES TO %I', owner_role, app_schema, app_role);
END
$app_role$;
