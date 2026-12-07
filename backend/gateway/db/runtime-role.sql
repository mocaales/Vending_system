-- Izvajalna vloga baze (#163), enako kot Java (#150) in Python (#162). Teče po vsaki migraciji kot
-- lastnik sheme; ime in geslo vloge pripravi runMigrations() v app_role.name in app_role.password.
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

    -- Nova vloga se ustvari, obstoječi (obstoječ volumen) se nastavi geslo.
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = app_role) THEN
        EXECUTE format('CREATE ROLE %I LOGIN PASSWORD %L', app_role, app_password);
    ELSE
        -- Ročno ustvarjena vloga ne sme imeti več, kot ji da ta skript.
        IF EXISTS (SELECT FROM pg_roles r
                   WHERE r.rolname = app_role
                     AND (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb
                          OR r.rolreplication OR r.rolbypassrls))
           OR EXISTS (SELECT FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.member
                      WHERE r.rolname = app_role) THEN
            RAISE EXCEPTION 'runtime database role % must not have role attributes or memberships',
                app_role;
        END IF;
        EXECUTE format('ALTER ROLE %I LOGIN PASSWORD %L', app_role, app_password);
    END IF;

    -- Baza in shema: povezava in uporaba, nikoli ustvarjanje (tudi ne začasnih tabel).
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), app_role);
    EXECUTE format('REVOKE TEMPORARY ON DATABASE %I FROM PUBLIC', current_database());
    EXECUTE format('REVOKE CREATE ON SCHEMA %I FROM PUBLIC', app_schema);
    EXECUTE format('REVOKE CREATE ON SCHEMA %I FROM %I', app_schema, app_role);
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', app_schema, app_role);

    -- Obstoječe tabele in sekvence: samo vrstice (REVOKE ALL najprej odvzame TRUNCATE in ostalo).
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA %I FROM %I', app_schema, app_role);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA %I TO %I',
        app_schema, app_role);
    EXECUTE format('REVOKE ALL ON TABLE %I.pgmigrations FROM %I', app_schema, app_role);
    EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA %I FROM %I', app_schema, app_role);
    EXECUTE format('GRANT USAGE ON ALL SEQUENCES IN SCHEMA %I TO %I', app_schema, app_role);

    -- Tabele in sekvence iz poznejših migracij dobijo enake pravice.
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I'
        || ' GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', owner_role, app_schema, app_role);
    EXECUTE format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA %I'
        || ' GRANT USAGE ON SEQUENCES TO %I', owner_role, app_schema, app_role);
END
$app_role$;
