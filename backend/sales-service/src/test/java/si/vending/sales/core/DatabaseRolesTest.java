package si.vending.sales.core;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static si.vending.sales.core.support.DatabaseRoles.APP_PASSWORD;
import static si.vending.sales.core.support.DatabaseRoles.APP_ROLE;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import javax.sql.DataSource;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import si.vending.sales.core.support.AbstractApiTest;
import si.vending.sales.core.support.DatabaseRoles;

/**
 * Issue #150: Flyway migrates as the schema owner; the service runs as the runtime role {@code
 * sales_app}, which may read and write rows but never change the schema. The role is created by the
 * Flyway callback after every migrate, so new and existing volumes behave the same. Its password
 * never appears in the log or in error messages.
 */
@ExtendWith(OutputCaptureExtension.class)
class DatabaseRolesTest extends AbstractApiTest {

  /** A table of this service and one of its columns, used for the negative checks. */
  private static final String TABLE = "sales";

  private static final String COLUMN = "machine_id";

  private static final String INSUFFICIENT_PRIVILEGE = "42501";

  @Autowired DataSource dataSource;

  private static String database() {
    return POSTGRES.getDatabaseName();
  }

  private static Connection app() throws SQLException {
    return DatabaseRoles.connect(POSTGRES, database(), APP_ROLE, APP_PASSWORD);
  }

  private static Connection owner() throws SQLException {
    return DatabaseRoles.owner(POSTGRES, database());
  }

  private static void assertInsufficientPrivilege(Connection connection, String sql) {
    assertThatThrownBy(
            () -> {
              try (Statement statement = connection.createStatement()) {
                statement.execute(sql);
              }
            })
        .as(sql)
        .isInstanceOfSatisfying(
            SQLException.class,
            e -> assertThat(e.getSQLState()).as(sql).isEqualTo(INSUFFICIENT_PRIVILEGE));
  }

  private static void execute(Connection connection, String sql) throws SQLException {
    try (Statement statement = connection.createStatement()) {
      statement.execute(sql);
    }
  }

  private static boolean bool(Connection connection, String sql) throws SQLException {
    try (Statement statement = connection.createStatement();
        ResultSet rs = statement.executeQuery(sql)) {
      rs.next();
      return rs.getBoolean(1);
    }
  }

  @Test
  void serviceConnectsAsTheRuntimeRoleWithoutRoleAttributes() throws SQLException {
    try (Connection connection = dataSource.getConnection();
        Statement statement = connection.createStatement();
        ResultSet rs =
            statement.executeQuery(
                "SELECT current_user, r.rolsuper OR r.rolcreaterole OR r.rolcreatedb"
                    + " OR r.rolreplication OR r.rolbypassrls"
                    + " FROM pg_roles r WHERE r.rolname = current_user")) {
      assertThat(rs.next()).isTrue();
      assertThat(rs.getString(1)).isEqualTo(APP_ROLE);
      assertThat(rs.getBoolean(2)).isFalse();
    }
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "DROP TABLE " + TABLE,
        "ALTER TABLE " + TABLE + " ADD COLUMN intruder INT",
        "TRUNCATE " + TABLE,
        "CREATE INDEX intruder_idx ON " + TABLE + " (" + COLUMN + ")",
        "CREATE TABLE intruder (id INT)",
        "CREATE TEMPORARY TABLE intruder (id INT)",
        "CREATE SCHEMA intruder",
        "DELETE FROM flyway_schema_history"
      })
  void runtimeRoleCannotChangeTheSchema(String sql) throws SQLException {
    try (Connection app = app()) {
      assertInsufficientPrivilege(app, sql);
    }
  }

  @Test
  void runtimeRoleHasExactlyRowPrivilegesOnEveryServiceTable() throws SQLException {
    List<String> tables = new ArrayList<>();
    try (Connection owner = owner();
        Statement statement = owner.createStatement();
        ResultSet rs =
            statement.executeQuery(
                "SELECT tablename FROM pg_tables WHERE schemaname = 'public'"
                    + " AND tablename <> 'flyway_schema_history'")) {
      while (rs.next()) {
        tables.add(rs.getString(1));
      }
      assertThat(tables).contains(TABLE);
      for (String table : tables) {
        for (String privilege : List.of("SELECT", "INSERT", "UPDATE", "DELETE")) {
          assertThat(bool(owner, check(table, privilege))).as(table + " " + privilege).isTrue();
        }
        for (String privilege : List.of("TRUNCATE", "REFERENCES", "TRIGGER", "MAINTAIN")) {
          assertThat(bool(owner, check(table, privilege))).as(table + " " + privilege).isFalse();
        }
      }
    }
  }

  private static String check(String table, String privilege) {
    return "SELECT has_table_privilege('" + APP_ROLE + "', '" + table + "', '" + privilege + "')";
  }

  @Test
  void tableAddedLaterByTheOwnerIsUsableThroughDefaultPrivileges() throws SQLException {
    try (Connection owner = owner()) {
      execute(owner, "CREATE TABLE later_feature (id BIGSERIAL PRIMARY KEY, note TEXT NOT NULL)");
      try (Connection app = app()) {
        assertThat(bool(app, "SELECT has_sequence_privilege('later_feature_id_seq', 'USAGE')"))
            .isTrue();
        assertThat(bool(app, "SELECT has_sequence_privilege('later_feature_id_seq', 'SELECT')"))
            .isFalse();
        execute(app, "INSERT INTO later_feature (note) VALUES ('a'), ('b')");
        execute(app, "UPDATE later_feature SET note = 'c' WHERE note = 'a'");
        execute(app, "DELETE FROM later_feature WHERE note = 'b'");
        assertThat(bool(app, "SELECT count(*) = 1 FROM later_feature WHERE note = 'c'")).isTrue();
        assertInsufficientPrivilege(app, "TRUNCATE later_feature");
        assertInsufficientPrivilege(app, "DROP TABLE later_feature");
      } finally {
        execute(owner, "DROP TABLE later_feature");
      }
    }
  }

  @Test
  void existingVolumeWithPreexistingRoleIsUpgradedAndThePasswordRotated(CapturedOutput output)
      throws SQLException {
    String legacy = "legacy_volume";
    String role = "sales_legacy_app";
    String rotated = "rotated'\"$pw$-7c2e";
    try (Connection owner = owner()) {
      execute(owner, "CREATE DATABASE " + legacy);
      execute(owner, "CREATE ROLE " + role + " LOGIN PASSWORD 'old-password'");
      try {
        // the volume as it was before issue #150, then two starts of the new version
        DatabaseRoles.flyway(POSTGRES, legacy, role, rotated, false).migrate();
        DatabaseRoles.flyway(POSTGRES, legacy, role, rotated, true).migrate();
        DatabaseRoles.flyway(POSTGRES, legacy, role, rotated, true).migrate();

        try (Connection app = DatabaseRoles.connect(POSTGRES, legacy, role, rotated)) {
          assertThat(bool(app, "SELECT count(*) = 0 FROM " + TABLE)).isTrue();
          assertInsufficientPrivilege(app, "TRUNCATE " + TABLE);
          assertInsufficientPrivilege(app, "DROP TABLE " + TABLE);
        }
        assertThatThrownBy(() -> DatabaseRoles.connect(POSTGRES, legacy, role, "old-password"))
            .isInstanceOf(SQLException.class);
        assertThat(output.getAll()).doesNotContain(rotated);
      } finally {
        execute(owner, "DROP DATABASE IF EXISTS " + legacy + " WITH (FORCE)");
        execute(owner, "DROP ROLE IF EXISTS " + role);
      }
    }
  }

  @Test
  void migrationRefusesTheOwnerAsRuntimeRole() {
    assertThatThrownBy(() ->
            DatabaseRoles.flyway(
                    POSTGRES, database(), POSTGRES.getUsername(), POSTGRES.getPassword(), true)
                .migrate())
        .isInstanceOf(FlywayException.class);
  }

  @Test
  void migrationRefusesAPrivilegedRuntimeRoleWithoutPrintingThePassword(CapturedOutput output)
      throws SQLException {
    String role = "sales_admin_app";
    String password = "never-printed-4b1d";
    try (Connection owner = owner()) {
      execute(owner, "CREATE ROLE " + role + " LOGIN CREATEROLE PASSWORD 'first'");
      try {
        assertThatThrownBy(
                () -> DatabaseRoles.flyway(POSTGRES, database(), role, password, true).migrate())
            .isInstanceOf(FlywayException.class)
            .satisfies(e -> assertThat(chain(e)).doesNotContain(password));
        assertThat(output.getAll()).doesNotContain(password);
      } finally {
        execute(owner, "DROP ROLE " + role);
      }
    }
  }

  @Test
  void truncateGuardsStillHoldForTheOwner() throws SQLException {
    for (String table : List.of("sales", "sales_closing", "sales_closing_total")) {
      try (Connection owner = owner()) {
        assertThatThrownBy(() -> execute(owner, "TRUNCATE " + table))
            .as(table)
            .isInstanceOfSatisfying(
                SQLException.class,
                e -> assertThat(e.getSQLState()).as(table).isNotEqualTo(INSUFFICIENT_PRIVILEGE));
      }
    }
  }

  private static String chain(Throwable e) {
    StringBuilder text = new StringBuilder();
    for (Throwable t = e; t != null; t = t.getCause()) {
      text.append(t).append('\n');
    }
    return text.toString();
  }
}
