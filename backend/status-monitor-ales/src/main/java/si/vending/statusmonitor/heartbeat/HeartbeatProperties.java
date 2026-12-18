package si.vending.statusmonitor.heartbeat;

import java.util.List;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Settings of the monitor; defaults are in application.yml. A wrong setting stops the start with a
 * message that names the environment variable and never contains the key.
 */
@ConfigurationProperties("heartbeat")
public record HeartbeatProperties(
    String apiKey,
    List<String> expectedServices,
    int downAfterSeconds,
    int historyDays,
    List<String> corsOrigins) {

  public static final Pattern NAME = Pattern.compile("^[a-z0-9][a-z0-9-]{0,62}$");

  public HeartbeatProperties {
    if (apiKey == null || apiKey.isBlank()) {
      throw new IllegalArgumentException(
          "HEARTBEAT_API_KEY is not set: the monitor does not start without a key for POST /heartbeats.");
    }
    expectedServices = clean(expectedServices);
    corsOrigins = clean(corsOrigins);
    for (String name : expectedServices) {
      if (!NAME.matcher(name).matches()) {
        throw new IllegalArgumentException(
            "EXPECTED_SERVICES contains an invalid service name: '" + name + "'.");
      }
    }
    if (corsOrigins.contains("*")) {
      throw new IllegalArgumentException(
          "CORS_ORIGINS must list explicit origins; '*' is not allowed.");
    }
    if (downAfterSeconds < 1) {
      throw new IllegalArgumentException("DOWN_AFTER_SECONDS must be at least 1.");
    }
    if (historyDays < 1) {
      throw new IllegalArgumentException("HISTORY_DAYS must be at least 1.");
    }
  }

  private static List<String> clean(List<String> values) {
    return values == null
        ? List.of()
        : values.stream().map(String::trim).filter(v -> !v.isEmpty()).distinct().toList();
  }

  @Override
  public String toString() {
    return "HeartbeatProperties[apiKey=***, expectedServices="
        + expectedServices
        + ", downAfterSeconds="
        + downAfterSeconds
        + ", historyDays="
        + historyDays
        + ", corsOrigins="
        + corsOrigins
        + "]";
  }
}
