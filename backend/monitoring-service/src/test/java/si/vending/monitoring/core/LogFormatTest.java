package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.spi.LoggingEvent;
import java.time.Instant;
import java.util.Map;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import si.vending.logging.LogFormat;
import tools.jackson.databind.json.JsonMapper;

/** Contract of the log line (stdout) and the JSON record published to RabbitMQ (issue #195). */
class LogFormatTest {

  private static final String SERVICE = "monitoring-service";
  private static final Pattern LINE =
      Pattern.compile(
          "^\\d{4}-\\d\\d-\\d\\d \\d\\d:\\d\\d:\\d\\d,\\d{3} (INFO|WARN|ERROR|DEBUG) \\S+"
              + " Correlation: \\S+ \\[monitoring-service [^\\]]+\\] - .+$");
  private static final long AT = Instant.parse("2026-12-15T16:26:04.797Z").toEpochMilli();
  private static final tools.jackson.core.type.TypeReference<Map<String, Object>> MAP =
      new tools.jackson.core.type.TypeReference<>() {};
  private static final LoggerContext CONTEXT = new LoggerContext();

  private static LoggingEvent event(Level level, String message, Map<String, String> mdc) {
    Logger logger = CONTEXT.getLogger("si.vending.monitoring.monitoring.Example");
    LoggingEvent e = new LoggingEvent(Logger.class.getName(), logger, level, message, null, null);
    e.setTimeStamp(AT);
    e.setMDCPropertyMap(mdc);
    return e;
  }

  private static final Map<String, String> HTTP =
      Map.of(
          "traceId", "3f2a",
          "method", "POST",
          "url", "http://monitoring-service:8000/v1/sales");

  @Test
  void lineFollowsTheContract() {
    String line = LogFormat.line(event(Level.INFO, "Prodaja zabeležena", HTTP), SERVICE);

    assertThat(line)
        .isEqualTo(
            "2026-12-15 16:26:04,797 INFO http://monitoring-service:8000/v1/sales Correlation: 3f2a"
                + " [monitoring-service si.vending.monitoring.monitoring.Example] - Prodaja zabeležena");
    assertThat(line).matches(LINE);
  }

  @Test
  void missingUrlAndCorrelationArePrintedAsDash() {
    String line = LogFormat.line(event(Level.WARN, "background", Map.of()), SERVICE);

    assertThat(line).contains(" WARN - Correlation: - [monitoring-service ").matches(LINE);
  }

  @Test
  void jsonRecordHasTheContractFields() {
    Map<String, Object> json =
        JsonMapper.builder()
            .build()
            .readValue(LogFormat.json(event(Level.WARN, "hello", HTTP), SERVICE), MAP);

    assertThat(json.keySet())
        .containsExactlyInAnyOrder(
            "timestamp",
            "level",
            "service",
            "logger",
            "method",
            "url",
            "correlationId",
            "message",
            "line");
    assertThat(json.get("timestamp")).isEqualTo("2026-12-15T16:26:04.797Z");
    assertThat(json.get("level")).isEqualTo("WARN");
    assertThat(json.get("service")).isEqualTo(SERVICE);
    assertThat(json.get("logger")).isEqualTo("si.vending.monitoring.monitoring.Example");
    assertThat(json.get("method")).isEqualTo("POST");
    assertThat(json.get("url")).isEqualTo("http://monitoring-service:8000/v1/sales");
    assertThat(json.get("correlationId")).isEqualTo("3f2a");
    assertThat(json.get("message")).isEqualTo("hello");
    assertThat((String) json.get("line")).matches(LINE);
  }

  @Test
  void outsideHttpMethodUrlAndCorrelationAreNull() {
    Map<String, Object> json =
        JsonMapper.builder()
            .build()
            .readValue(LogFormat.json(event(Level.INFO, "job", Map.of()), SERVICE), MAP);

    assertThat(json.get("method")).isNull();
    assertThat(json.get("url")).isNull();
    assertThat(json.get("correlationId")).isNull();
  }

  @Test
  void traceLevelIsReportedAsDebug() {
    assertThat(LogFormat.line(event(Level.TRACE, "t", Map.of()), SERVICE)).contains(" DEBUG ");
  }

  @Test
  void controlCharactersCannotSplitALineOrForgeARecord() {
    String evil = "ok\r\n2026-12-15 16:26:04,797 ERROR forged\u0000\u001b[31m\u2028end";

    String line = LogFormat.line(event(Level.INFO, evil, HTTP), SERVICE);
    String json = LogFormat.json(event(Level.INFO, evil, HTTP), SERVICE);

    assertThat(line).doesNotContainPattern("[\\p{Cc}\\u2028\\u2029]");
    assertThat(line).endsWith("- ok  2026-12-15 16:26:04,797 ERROR forged  [31m end");
    assertThat(json).doesNotContainPattern("[\\p{Cc}\\u2028\\u2029]");
  }

  @Test
  void messageIsCappedAt4000Characters() {
    String line = LogFormat.line(event(Level.INFO, "x".repeat(10_000), HTTP), SERVICE);

    assertThat(line).endsWith(" - " + "x".repeat(4000));
    assertThat(LogFormat.sanitize("y".repeat(10))).isEqualTo("y".repeat(10));
  }

  @Test
  void exceptionsAreRenderedOnTheSameLine() {
    Logger logger = CONTEXT.getLogger("x.Y");
    LoggingEvent e =
        new LoggingEvent(
            Logger.class.getName(),
            logger,
            Level.ERROR,
            "failed",
            new IllegalStateException("boom"),
            null);
    e.setMDCPropertyMap(Map.of());

    String line = LogFormat.line(e, SERVICE);

    assertThat(line)
        .contains("failed")
        .contains("IllegalStateException: boom")
        .doesNotContain("\n");
  }
}
