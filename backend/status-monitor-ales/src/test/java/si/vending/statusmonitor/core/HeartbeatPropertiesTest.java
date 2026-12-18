package si.vending.statusmonitor.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import si.vending.statusmonitor.heartbeat.HeartbeatProperties;

/** Misconfiguration stops the start with a clear message and never prints the key. */
class HeartbeatPropertiesTest {

  private final ApplicationContextRunner runner =
      new ApplicationContextRunner()
          .withUserConfiguration(Config.class)
          .withPropertyValues(
              "heartbeat.api-key=a-long-enough-test-key-1234",
              "heartbeat.expected-services=gateway,sales-service",
              "heartbeat.down-after-seconds=90",
              "heartbeat.history-days=7",
              "heartbeat.cors-origins=http://localhost:5173");

  @EnableConfigurationProperties(HeartbeatProperties.class)
  static class Config {}

  @Test
  void validSettingsStart() {
    runner.run(context -> {
      assertThat(context).hasNotFailed();
      assertThat(context.getBean(HeartbeatProperties.class).toString())
          .doesNotContain("a-long-enough-test-key-1234");
    });
  }

  @Test
  void missingOrBlankKeyFailsWithAClearMessage() {
    runner
        .withPropertyValues("heartbeat.api-key=")
        .run(context ->
            assertThat(context).getFailure().rootCause().hasMessageContaining("HEARTBEAT_API_KEY"));
    runner
        .withPropertyValues("heartbeat.api-key=   ")
        .run(context ->
            assertThat(context).getFailure().rootCause().hasMessageContaining("HEARTBEAT_API_KEY"));
  }

  @Test
  void wildcardCorsOriginFails() {
    runner
        .withPropertyValues("heartbeat.cors-origins=http://localhost:5173,*")
        .run(context ->
            assertThat(context).getFailure().rootCause().hasMessageContaining("CORS_ORIGINS"));
  }

  @Test
  void nonPositiveThresholdsFail() {
    runner
        .withPropertyValues("heartbeat.down-after-seconds=0")
        .run(context ->
            assertThat(context)
                .getFailure()
                .rootCause()
                .hasMessageContaining("DOWN_AFTER_SECONDS"));
    runner
        .withPropertyValues("heartbeat.history-days=0")
        .run(context ->
            assertThat(context).getFailure().rootCause().hasMessageContaining("HISTORY_DAYS"));
  }
}
