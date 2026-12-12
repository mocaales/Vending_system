package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.boot.logging.LoggingSystem;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.annotation.DirtiesContext;
import org.testcontainers.rabbitmq.RabbitMQContainer;
import si.vending.monitoring.core.support.AbstractApiTest;
import tools.jackson.databind.json.JsonMapper;

/** Log records reach the vending.logs exchange as JSON with the contract's AMQP properties. */
@SpringBootTest(
    webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "test.logging=publishing")
@DirtiesContext
class AmqpLogPublishingTest extends AbstractApiTest {

  private static final RabbitMQContainer RABBIT = new RabbitMQContainer("rabbitmq:4-alpine");
  private static final String QUEUE = "vending.logs.test." + UUID.randomUUID();
  private static final CachingConnectionFactory CONNECTION;

  static {
    RABBIT.start();
    CONNECTION = new CachingConnectionFactory(RABBIT.getHost(), RABBIT.getAmqpPort());
    RabbitAdmin admin = new RabbitAdmin(CONNECTION);
    TopicExchange exchange = new TopicExchange("vending.logs", true, false);
    Queue queue = new Queue(QUEUE, true, false, false);
    admin.declareExchange(exchange);
    admin.declareQueue(queue);
    admin.declareBinding(BindingBuilder.bind(queue).to(exchange).with("logs.#"));
    // Boot configures logging once per JVM; make it read the settings below when this context
    // starts
    LoggingSystem.get(AmqpLogPublishingTest.class.getClassLoader()).cleanUp();
    // the logging system reads these while the application context starts
    System.setProperty("log.amqp.enabled", "true");
    System.setProperty("rabbitmq.host", RABBIT.getHost());
    System.setProperty("rabbitmq.port", String.valueOf(RABBIT.getAmqpPort()));
    System.setProperty("rabbitmq.log.user", RABBIT.getAdminUsername());
    System.setProperty("rabbitmq.log.password", RABBIT.getAdminPassword());
  }

  @AfterAll
  static void cleanUp() {
    for (String key :
        List.of(
            "log.amqp.enabled",
            "rabbitmq.host",
            "rabbitmq.port",
            "rabbitmq.log.user",
            "rabbitmq.log.password")) {
      System.clearProperty(key);
    }
    CONNECTION.destroy();
    RABBIT.stop();
  }

  @Test
  @SuppressWarnings("unchecked")
  void requestWithTraceIdEndsUpInTheBoundQueue() throws Exception {
    get("/does/not/exist?secret=q", "X-Trace-Id", "abc");

    RabbitTemplate template = new RabbitTemplate(CONNECTION);
    List<Message> seen = new ArrayList<>();
    Message found = null;
    long deadline = System.currentTimeMillis() + 15_000;
    while (found == null && System.currentTimeMillis() < deadline) {
      Message m = template.receive(QUEUE, 500);
      if (m == null) {
        continue;
      }
      seen.add(m);
      if ("abc".equals(m.getMessageProperties().getCorrelationId())
          && new String(m.getBody(), StandardCharsets.UTF_8).contains("AccessLogFilter")) {
        found = m;
      }
    }

    assertThat(found)
        .as("record with correlation id abc among %d messages", seen.size())
        .isNotNull();
    Map<String, Object> json =
        JsonMapper.builder()
            .build()
            .readValue(new String(found.getBody(), StandardCharsets.UTF_8), Map.class);
    assertThat(json.get("correlationId")).isEqualTo("abc");
    assertThat(json.get("service")).isEqualTo("monitoring-service");
    assertThat(json.get("level")).isEqualTo("INFO");
    assertThat(json.get("method")).isEqualTo("GET");
    assertThat(json.get("url")).isEqualTo("http://localhost:" + port + "/does/not/exist");
    assertThat((String) json.get("message")).startsWith("GET /does/not/exist -> 404");
    assertThat((String) json.get("line")).contains("Correlation: abc [monitoring-service ");
    assertThat(found.toString()).doesNotContain("secret=q");

    var props = found.getMessageProperties();
    assertThat(props.getCorrelationId()).isEqualTo("abc");
    assertThat(UUID.fromString(props.getMessageId())).isNotNull();
    assertThat(props.getContentType()).isEqualTo("application/json");
    assertThat(props.getReceivedDeliveryMode()).isEqualTo(MessageDeliveryMode.PERSISTENT);
    assertThat(props.getAppId()).isEqualTo("monitoring-service");
    assertThat(props.getReceivedRoutingKey()).isEqualTo("logs.monitoring-service.info");
  }
}
