package si.vending.statusmonitor.core;

import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Creates the schema at startup. A plain runner instead of the Flyway auto-configuration: it keeps
 * the ahead-of-time processed start (and the class data sharing training run, which exits before
 * runners) free of any database access. A failed migration stops the start.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class Migrations implements ApplicationRunner {

  private final DataSource dataSource;
  private volatile boolean done;

  public Migrations(DataSource dataSource) {
    this.dataSource = dataSource;
  }

  @Override
  public void run(ApplicationArguments args) {
    Flyway.configure()
        .dataSource(dataSource)
        .locations("classpath:db/migration")
        // A database that is waking up (Neon) may refuse the first connections.
        .connectRetries(3)
        .load()
        .migrate();
    done = true;
  }

  public boolean isDone() {
    return done;
  }
}
