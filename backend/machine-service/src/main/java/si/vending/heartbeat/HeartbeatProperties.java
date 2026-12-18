package si.vending.heartbeat;

import java.util.Map;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Settings of the heartbeat sender. The prefix {@code heartbeat} maps from {@code
 * HEARTBEAT_URL_<MEMBER>} to {@code heartbeat.url.<member>}, {@code HEARTBEAT_API_KEY} to {@code
 * heartbeat.api-key} and {@code HEARTBEAT_INTERVAL_SECONDS} to {@code heartbeat.interval-seconds}.
 * No other environment variable starts with {@code HEARTBEAT_}, so relaxed binding cannot be
 * hijacked (see ConfigurationPrefixGuardTest).
 */
@ConfigurationProperties("heartbeat")
public record HeartbeatProperties(Map<String, String> url, String apiKey, Integer intervalSeconds) {

  public static final int DEFAULT_INTERVAL_SECONDS = 30;

  public HeartbeatProperties {
    url = url == null ? Map.of() : Map.copyOf(url);
    apiKey = apiKey == null ? "" : apiKey;
    intervalSeconds =
        intervalSeconds == null || intervalSeconds < 1 ? DEFAULT_INTERVAL_SECONDS : intervalSeconds;
  }
}
