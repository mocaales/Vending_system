package si.vending.statusmonitor.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;
import si.vending.statusmonitor.support.AbstractApiTest;
import si.vending.statusmonitor.support.Http;

/**
 * A database that is asleep or unreachable gives 503 DEPENDENCY_UNAVAILABLE (never 500) and
 * /health/live never touches it. Own container, so the shared one is not disturbed.
 */
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {"spring.datasource.hikari.connection-timeout=1500"})
@DirtiesContext
class DatabaseDownTest {

  private static final PostgreSQLContainer DB = new PostgreSQLContainer("postgres:17-alpine");

  static {
    DB.start();
  }

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", DB::getJdbcUrl);
    registry.add("spring.datasource.username", DB::getUsername);
    registry.add("spring.datasource.password", DB::getPassword);
    registry.add("heartbeat.api-key", () -> AbstractApiTest.KEY);
  }

  @Value("${local.server.port}")
  int port;

  @Test
  void everyDatabaseCallIs503WhileLiveStaysUp() {
    assertThat(Http.get(port, "/health/ready").status()).isEqualTo(200);

    DB.stop();

    AbstractApiTest.assertError(Http.get(port, "/health/ready"), 503, "DEPENDENCY_UNAVAILABLE");
    AbstractApiTest.assertError(Http.get(port, "/status"), 503, "DEPENDENCY_UNAVAILABLE");
    AbstractApiTest.assertError(Http.get(port, "/status/gateway"), 503, "DEPENDENCY_UNAVAILABLE");
    AbstractApiTest.assertError(
        Http.get(port, "/heartbeats/gateway"), 503, "DEPENDENCY_UNAVAILABLE");
    AbstractApiTest.assertError(
        Http.post(
            port,
            "/heartbeats",
            "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":1}",
            "X-Heartbeat-Key",
            AbstractApiTest.KEY),
        503,
        "DEPENDENCY_UNAVAILABLE");
    assertThat(Http.get(port, "/health/live").status()).isEqualTo(200);
  }
}
