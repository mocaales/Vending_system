package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import si.vending.monitoring.core.support.AbstractApiTest;
import si.vending.monitoring.core.support.Http;

/** A broker that cannot be reached never changes, delays or fails a request. */
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = {
      "test.logging=broker-down",
      "log.amqp.enabled=true",
      "rabbitmq.host=127.0.0.1",
      "rabbitmq.port=1"
    })
@DirtiesContext
class AmqpBrokerDownTest extends AbstractApiTest {

  static {
    // Boot configures logging once per JVM; make it read this context's properties
    LoggingSystem.get(AmqpBrokerDownTest.class.getClassLoader()).cleanUp();
  }

  @Test
  void requestsKeepTheirStatusAndStayFastWhileTheBrokerIsDown() {
    for (int i = 0; i < 50; i++) {
      get("/does/not/exist");
    }

    List<Long> millis = new ArrayList<>();
    for (int i = 0; i < 30; i++) {
      long start = System.nanoTime();
      Http.Response response = get("/does/not/exist");
      millis.add((System.nanoTime() - start) / 1_000_000);
      assertThat(response.status()).isEqualTo(404);
    }

    assertThat(millis).as("request durations in ms").allMatch(ms -> ms < 100);
  }

  @Test
  void healthStaysUpAndThePublisherIsActive() {
    assertThat(get("/health/live").status()).isEqualTo(200);
    assertThat(get("/health/ready").status()).isEqualTo(200);

    var root =
        ((ch.qos.logback.classic.LoggerContext) org.slf4j.LoggerFactory.getILoggerFactory())
            .getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
    assertThat(root.getAppender("AMQP"))
        .isInstanceOfSatisfying(
            si.vending.logging.AmqpLogAppender.class,
            appender -> {
              assertThat(appender.isEnabled()).isTrue();
              assertThat(appender.isStarted()).isTrue();
            });
  }
}
