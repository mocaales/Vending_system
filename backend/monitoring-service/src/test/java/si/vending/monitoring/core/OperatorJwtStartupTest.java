package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class OperatorJwtStartupTest {
  private final ApplicationContextRunner runner =
      new ApplicationContextRunner()
          .withUserConfiguration(CoreConfig.class)
          .withPropertyValues("core.service-tokens.gateway=test-gateway");

  @ParameterizedTest
  @ValueSource(strings = {"", "short", "1234567890123456789012345678901"})
  void rejectsWeakSecret(String secret) {
    runner.withPropertyValues("JWT_SECRET=" + secret).run(c -> assertThat(c).hasFailed());
  }

  @Test
  void missingSecretFails() {
    runner.run(c -> assertThat(c).hasFailed());
  }

  @Test
  void usesUtf8Bytes() {
    runner
        .withPropertyValues("JWT_SECRET=" + "é".repeat(16))
        .run(c -> assertThat(c).hasNotFailed());
  }
}
