package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import si.vending.logging.LogFormat;
import si.vending.monitoring.core.support.AbstractApiTest;

/** What the service writes to its log while serving requests (issue #195). */
class LoggingBehaviourTest extends AbstractApiTest {

  private final Logger root = (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
  private ListAppender<ILoggingEvent> events;

  @BeforeEach
  void attach() {
    events = new ListAppender<>();
    events.setContext(root.getLoggerContext());
    events.start();
    root.addAppender(events);
  }

  @AfterEach
  void detach() {
    root.detachAppender(events);
  }

  private List<ILoggingEvent> forTrace(String traceId) {
    return List.copyOf(events.list).stream()
        .filter(e -> traceId.equals(e.getMDCPropertyMap().get("traceId")))
        .toList();
  }

  @Test
  void everyRequestWritesOneAccessLineWithMethodAndUrl() {
    get("/does/not/exist?email=a@b.si&token=zzz", "X-Trace-Id", "acc-1");

    List<ILoggingEvent> mine =
        forTrace("acc-1").stream()
            .filter(e -> e.getLoggerName().endsWith("AccessLogFilter"))
            .toList();
    assertThat(mine).hasSize(1);
    ILoggingEvent e = mine.get(0);
    assertThat(e.getLevel()).isEqualTo(Level.INFO);
    assertThat(e.getFormattedMessage()).matches("GET /does/not/exist -> 404 \\(\\d+ ms\\)");
    assertThat(e.getMDCPropertyMap())
        .containsEntry("method", "GET")
        .containsEntry("url", "http://localhost:" + port + "/does/not/exist");
  }

  @Test
  void healthAndOpenApiProduceNoInfoRecords() {
    get("/health/live", "X-Trace-Id", "hl-1");
    get("/health/ready", "X-Trace-Id", "hl-2");
    get("/openapi.json", "X-Trace-Id", "hl-3");
    get("/v3/api-docs", "X-Trace-Id", "hl-4");
    get("/health", "X-Trace-Id", "hl-5");

    for (String id : List.of("hl-1", "hl-2", "hl-3", "hl-4", "hl-5")) {
      assertThat(forTrace(id))
          .filteredOn(e -> e.getLoggerName().endsWith("AccessLogFilter"))
          .noneMatch(e -> e.getLevel().isGreaterOrEqual(Level.INFO));
    }
  }

  @Test
  void unauthorisedRequestIsLoggedAsWarningWithoutCredentials() {
    var response =
        get(
            "/v1/alerts",
            "X-Trace-Id",
            "sec-1",
            "Authorization",
            "Bearer SECRET-JWT-VALUE",
            "X-Service-Token",
            "SECRET-SERVICE-TOKEN",
            "X-Machine-Key",
            "SECRET-MACHINE-KEY");

    assertThat(response.status()).isIn(401, 403);
    List<ILoggingEvent> mine = forTrace("sec-1");
    assertThat(mine).isNotEmpty();
    assertThat(mine).anyMatch(e -> e.getLevel() == Level.WARN);
    for (ILoggingEvent e : mine) {
      String all =
          LogFormat.line(e, "monitoring-service")
              + LogFormat.json(e, "monitoring-service")
              + e.getMDCPropertyMap();
      assertThat(all)
          .doesNotContain("SECRET-JWT-VALUE", "SECRET-SERVICE-TOKEN", "SECRET-MACHINE-KEY");
    }
  }
}
