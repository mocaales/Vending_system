package si.vending.logging;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.LoggerContext;
import ch.qos.logback.classic.spi.LoggingEvent;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Message;

class AmqpLogAppenderTest {

  @Test
  void retriedSendKeepsTheSameMessageId() {
    var record =
        new AmqpLogAppender.Record(
            "11111111-1111-1111-1111-111111111111",
            "logs.x.info",
            "abc",
            1L,
            "{}".getBytes(StandardCharsets.UTF_8));
    Message first = AmqpLogAppender.buildMessage(record, "x");
    Message second = AmqpLogAppender.buildMessage(record, "x");
    assertThat(first.getMessageProperties().getMessageId())
        .isEqualTo("11111111-1111-1111-1111-111111111111")
        .isEqualTo(second.getMessageProperties().getMessageId());
  }

  @Test
  void brokerClientAndOwnThreadEventsAreIgnored() {
    LoggerContext ctx = new LoggerContext();
    assertThat(AmqpLogAppender.isOwnTraffic(event(ctx, "org.springframework.amqp.rabbit.X")))
        .isTrue();
    assertThat(AmqpLogAppender.isOwnTraffic(event(ctx, "com.rabbitmq.client.impl.Y"))).isTrue();
    assertThat(AmqpLogAppender.isOwnTraffic(event(ctx, "si.vending.sales.SaleService"))).isFalse();
    var own = event(ctx, "si.vending.sales.SaleService");
    own.setThreadName("log-amqp-sender");
    assertThat(AmqpLogAppender.isOwnTraffic(own)).isTrue();
  }

  private static LoggingEvent event(LoggerContext ctx, String logger) {
    return new LoggingEvent("f", ctx.getLogger(logger), Level.INFO, "m", null, null);
  }
}
