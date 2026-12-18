package si.vending.statusmonitor.core;

import io.swagger.v3.oas.annotations.Hidden;
import java.util.Map;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * {@code live} never touches the database (the platform probes it and must not wake the database);
 * {@code ready} does.
 */
@Hidden
@RestController
public class HealthController {

  private final JdbcClient jdbc;

  public HealthController(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  @GetMapping("/health/live")
  public Map<String, String> live() {
    return Map.of("status", "UP");
  }

  @GetMapping("/health/ready")
  public Map<String, String> ready() {
    try {
      jdbc.sql("SELECT 1").query(Integer.class).single();
    } catch (DataAccessException e) {
      throw new DependencyUnavailableException("Database is not reachable.");
    }
    return Map.of("status", "UP");
  }
}
