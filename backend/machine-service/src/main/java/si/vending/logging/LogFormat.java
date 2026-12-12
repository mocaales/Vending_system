package si.vending.logging;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.classic.spi.ThrowableProxyUtil;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Map;

/**
 * The one place that decides what a log record looks like: the stdout line and the JSON record
 * published to RabbitMQ (docs/03 §12). Every text that reaches a record is sanitised here, so a
 * request value cannot split a line or forge a record.
 */
public final class LogFormat {

  public static final int MAX_MESSAGE = 4000;
  private static final int MAX_URL = 512;
  private static final String NONE = "-";

  private static final DateTimeFormatter LINE_TIME =
      DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss,SSS").withZone(ZoneOffset.UTC);
  private static final DateTimeFormatter JSON_TIME =
      DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'").withZone(ZoneOffset.UTC);

  private LogFormat() {}

  /** {@code 2026-12-15 16:26:04,797 INFO <url> Correlation: <id> [<service> <logger>] - <text>}. */
  public static String line(ILoggingEvent event, String service) {
    Map<String, String> mdc = event.getMDCPropertyMap();
    String url = orDash(clean(mdc.get("url"), MAX_URL));
    String correlation = orDash(correlationId(event));
    return LINE_TIME.format(Instant.ofEpochMilli(event.getTimeStamp()))
        + " "
        + level(event)
        + " "
        + url
        + " Correlation: "
        + correlation
        + " ["
        + sanitize(service)
        + " "
        + sanitize(event.getLoggerName())
        + "] - "
        + orDash(message(event));
  }

  /** The JSON record of the contract (fields in a fixed order, null outside an HTTP request). */
  public static String json(ILoggingEvent event, String service) {
    Map<String, String> mdc = event.getMDCPropertyMap();
    StringBuilder out = new StringBuilder(512).append('{');
    field(out, "timestamp", JSON_TIME.format(Instant.ofEpochMilli(event.getTimeStamp())));
    field(out, "level", level(event));
    field(out, "service", sanitize(service));
    field(out, "logger", sanitize(event.getLoggerName()));
    field(out, "method", clean(mdc.get("method"), 16));
    field(out, "url", clean(mdc.get("url"), MAX_URL));
    field(out, "correlationId", correlationId(event));
    field(out, "message", message(event));
    field(out, "line", line(event, service));
    out.setCharAt(out.length() - 1, '}');
    return out.toString();
  }

  /** DEBUG, INFO, WARN or ERROR (TRACE is reported as DEBUG). */
  public static String level(ILoggingEvent event) {
    Level level = event.getLevel();
    if (level.isGreaterOrEqual(Level.ERROR)) {
      return "ERROR";
    }
    if (level.isGreaterOrEqual(Level.WARN)) {
      return "WARN";
    }
    return level.isGreaterOrEqual(Level.INFO) ? "INFO" : "DEBUG";
  }

  /** The request's trace id (X-Trace-Id) or null outside a request. */
  public static String correlationId(ILoggingEvent event) {
    return clean(event.getMDCPropertyMap().get("traceId"), 64);
  }

  /** Replaces every control character (and line/paragraph separators) with a space. */
  public static String sanitize(String text) {
    if (text == null) {
      return "";
    }
    StringBuilder out = null;
    for (int i = 0; i < text.length(); i++) {
      char c = text.charAt(i);
      if (Character.isISOControl(c) || c == ' ' || c == ' ') {
        if (out == null) {
          out = new StringBuilder(text);
        }
        out.setCharAt(i, ' ');
      }
    }
    return out == null ? text : out.toString();
  }

  /** Formatted message plus exception on one line, sanitised and capped at 4000 characters. */
  static String message(ILoggingEvent event) {
    String text = event.getFormattedMessage();
    IThrowableProxy throwable = event.getThrowableProxy();
    if (throwable != null) {
      String trace = ThrowableProxyUtil.asString(throwable).strip();
      text = (text == null ? "" : text) + " | " + trace.replaceAll("\\R\\s*", " | ");
    }
    String clean = sanitize(text);
    return clean.length() > MAX_MESSAGE ? clean.substring(0, MAX_MESSAGE) : clean;
  }

  private static String clean(String value, int max) {
    if (value == null || value.isBlank()) {
      return null;
    }
    String clean = sanitize(value);
    return clean.length() > max ? clean.substring(0, max) : clean;
  }

  private static String orDash(String value) {
    return value == null || value.isEmpty() ? NONE : value;
  }

  private static void field(StringBuilder out, String name, String value) {
    out.append('"').append(name).append("\":");
    if (value == null) {
      out.append("null");
    } else {
      out.append('"');
      for (int i = 0; i < value.length(); i++) {
        char c = value.charAt(i);
        switch (c) {
          case '"' -> out.append("\\\"");
          case '\\' -> out.append("\\\\");
          default -> {
            if (c < 0x20) {
              out.append(String.format("\\u%04x", (int) c));
            } else {
              out.append(c);
            }
          }
        }
      }
      out.append('"');
    }
    out.append(',');
  }
}
