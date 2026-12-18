package si.vending.statusmonitor.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Black-box tests: the whole service on a random port against a real PostgreSQL (one container per
 * test JVM) with a clock the test controls.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@Import(TestClockConfig.class)
public abstract class AbstractApiTest {

  public static final String KEY = "test-heartbeat-key-0123456789";
  public static final String ALLOWED_ORIGIN = "http://localhost:5173";

  protected static final PostgreSQLContainer POSTGRES =
      new PostgreSQLContainer("postgres:17-alpine");

  static {
    POSTGRES.start();
  }

  @DynamicPropertySource
  static void properties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
    registry.add("spring.datasource.username", POSTGRES::getUsername);
    registry.add("spring.datasource.password", POSTGRES::getPassword);
    registry.add("heartbeat.api-key", () -> KEY);
  }

  @Value("${local.server.port}")
  protected int port;

  @Autowired protected JdbcClient jdbc;
  @Autowired protected MutableClock clock;

  @BeforeEach
  void cleanSlate() {
    jdbc.sql("TRUNCATE heartbeat").update();
    clock.set(MutableClock.START);
  }

  protected Http.Response get(String path, String... headers) {
    return Http.get(port, path, headers);
  }

  protected Http.Response post(String path, String json, String... headers) {
    return Http.post(port, path, json, headers);
  }

  protected Http.Response send(String heartbeatJson) {
    return post("/heartbeats", heartbeatJson, "X-Heartbeat-Key", KEY);
  }

  protected Http.Response heartbeat(String name, String status, int ms) {
    return send(
        "{\"imeStoritve\":\"%s\",\"status\":\"%s\",\"odzivniCasMs\":%d}"
            .formatted(name, status, ms));
  }

  /** Asserts the uniform error body {@code {code, message, traceId}} and nothing else. */
  public static void assertError(Http.Response response, int status, String code) {
    assertThat(response.status()).isEqualTo(status);
    Map<String, Object> body = response.json();
    assertThat(body.keySet()).isEqualTo(Set.of("code", "message", "traceId"));
    assertThat(body.get("code")).isEqualTo(code);
    assertThat(body.get("message")).asString().isNotBlank();
    assertThat(body.get("traceId")).asString().isNotBlank();
    assertThat(body.get("traceId")).isEqualTo(response.header("X-Trace-Id"));
    assertThat(response.body()).doesNotContain("Exception").doesNotContain("\tat ");
  }
}
