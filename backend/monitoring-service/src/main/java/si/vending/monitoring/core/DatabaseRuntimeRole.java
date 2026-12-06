package si.vending.monitoring.core;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Statement;
import org.flywaydb.core.api.FlywayException;
import org.flywaydb.core.api.callback.Callback;
import org.flywaydb.core.api.callback.Context;
import org.flywaydb.core.api.callback.Event;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** Configures the application database role after Flyway has created or upgraded the schema. */
@Component
public final class DatabaseRuntimeRole implements Callback {
  private final String username;
  private final String password;

  public DatabaseRuntimeRole(
      @Value("${spring.datasource.username}") String username,
      @Value("${spring.datasource.password}") String password) {
    this.username = username;
    this.password = password;
  }

  @Override
  public boolean supports(Event event, Context context) {
    return event == Event.AFTER_MIGRATE;
  }

  @Override
  public boolean canHandleInTransaction(Event event, Context context) {
    return true;
  }

  @Override
  public void handle(Event event, Context context) {
    try (PreparedStatement credentials =
            context
                .getConnection()
                .prepareStatement(
                    "SELECT set_config('app_role.name', ?, true),"
                        + " set_config('app_role.password', ?, true)");
        Statement grants = context.getConnection().createStatement()) {
      // Bind the password as a parameter so it never appears in the callback SQL.
      credentials.setString(1, username);
      credentials.setString(2, password);
      credentials.execute();
      grants.execute(
          new ClassPathResource("db/runtime-role.sql").getContentAsString(StandardCharsets.UTF_8));
    } catch (SQLException e) {
      throw new FlywayException(
          "Could not configure the runtime database role (SQLSTATE " + e.getSQLState() + ").");
    } catch (IOException e) {
      throw new FlywayException("Could not read runtime database role grants.", e);
    }
  }

  @Override
  public String getCallbackName() {
    return "runtime database role";
  }
}
