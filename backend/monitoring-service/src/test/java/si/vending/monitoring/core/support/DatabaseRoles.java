package si.vending.monitoring.core.support;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.callback.Callback;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;
import si.vending.monitoring.core.DatabaseRuntimeRole;

/**
 * Issue #150: Flyway migrates as the schema owner (the container's user), the service connects as
 * the restricted runtime role {@link #APP_ROLE}. Tests wire the same split as Compose.
 */
public final class DatabaseRoles {

  public static final String APP_ROLE = "monitoring_app";
  public static final String APP_PASSWORD = "monitoring-app-test-password";

  private DatabaseRoles() {}

  /** Owner credentials for Flyway, the runtime role for the application datasource. */
  public static void register(DynamicPropertyRegistry registry, PostgreSQLContainer db) {
    registry.add("spring.datasource.url", db::getJdbcUrl);
    registry.add("spring.datasource.username", () -> APP_ROLE);
    registry.add("spring.datasource.password", () -> APP_PASSWORD);
    registry.add("spring.flyway.user", db::getUsername);
    registry.add("spring.flyway.password", db::getPassword);
  }

  private static String url(PostgreSQLContainer db, String database) {
    return "jdbc:postgresql://" + db.getHost() + ":" + db.getMappedPort(5432) + "/" + database;
  }

  public static Connection connect(
      PostgreSQLContainer db, String database, String user, String password) throws SQLException {
    return DriverManager.getConnection(url(db, database), user, password);
  }

  public static Connection owner(PostgreSQLContainer db, String database) throws SQLException {
    return connect(db, database, db.getUsername(), db.getPassword());
  }

  /**
   * Flyway as the service runs it at startup. {@code callbacks = false} migrates the way services
   * did before issue #150 (no runtime role), i.e. an existing volume.
   */
  public static Flyway flyway(
      PostgreSQLContainer db,
      String database,
      String appRole,
      String appPassword,
      boolean callbacks) {
    return Flyway.configure()
        .dataSource(url(db, database), db.getUsername(), db.getPassword())
        .locations("classpath:db/migration")
        .callbacks(
            callbacks
                ? new Callback[] {new DatabaseRuntimeRole(appRole, appPassword)}
                : new Callback[0])
        .load();
  }
}
