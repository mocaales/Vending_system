package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import com.zaxxer.hikari.HikariDataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import si.vending.monitoring.core.support.AbstractApiTest;
import si.vending.monitoring.core.support.DatabaseRoles;

/** Flyway runs scripts from db/migration/ at startup; HikariCP pool is 5. */
class PersistenceTest extends AbstractApiTest {

  @Autowired JdbcTemplate jdbc;
  @Autowired DataSource dataSource;

  @Test
  void flywayAppliedMigrationsAtStartup() throws SQLException {
    // the history belongs to the migration role; the runtime role cannot read it (issue #150)
    try (Connection owner = DatabaseRoles.owner(POSTGRES, POSTGRES.getDatabaseName());
        ResultSet rs =
            owner
                .createStatement()
                .executeQuery("SELECT count(*) FROM flyway_schema_history WHERE success")) {
      assertThat(rs.next()).isTrue();
      assertThat(rs.getInt(1)).isGreaterThanOrEqualTo(1);
    }
    // table created by the test-only migration src/test/resources/db/migration/V0_1__...
    assertThat(
            jdbc.queryForObject(
                "SELECT to_regclass('public.core_test_marker')::text", String.class))
        .isEqualTo("core_test_marker");
  }

  @Test
  void connectionPoolHasFiveConnections() {
    assertThat(dataSource).isInstanceOf(HikariDataSource.class);
    assertThat(((HikariDataSource) dataSource).getMaximumPoolSize()).isEqualTo(5);
  }
}
