package si.vending.sales.sales;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.slf4j.MDC;
import si.vending.sales.core.support.LogCapture;
import si.vending.sales.sales.support.DependencyStub.Reply;
import si.vending.sales.sales.support.OutboxTest;

/** Business events and the correlation of the outbox worker in the log (issue #199). */
class BusinessLogTest extends OutboxTest {

  private static final String[] BUSINESS = {
    "SaleService", "OutboxWorker", "SaleQueryService", "ClosingService"
  };

  private String acceptWithTrace(Map<String, Object> body, String machineId, String trace) {
    var response =
        post(
            "/v1/sales",
            json(body),
            "X-Service-Token",
            GATEWAY_TOKEN,
            "X-Machine-Id",
            machineId,
            "X-Trace-Id",
            trace);
    assertThat(response.status()).as(response.body()).isEqualTo(201);
    return (String) body.get("saleId");
  }

  private static List<ILoggingEvent> about(LogCapture log, String logger, String saleId) {
    return log.from(logger).stream().filter(e -> e.getFormattedMessage().contains(saleId)).toList();
  }

  @Test
  void deliveryLogCarriesTheTraceIdOfTheRequestThatAcceptedTheSale() {
    Setup setup = knownSlot();
    Map<String, Object> body = sale(setup);
    try (LogCapture log = new LogCapture()) {
      String saleId = acceptWithTrace(body, setup.machineId(), "abc");
      INVENTORY.scriptDecrease(Reply.applied());

      runOnce();

      List<ILoggingEvent> accepted = about(log, "SaleService", saleId);
      assertThat(accepted).hasSize(1);
      assertThat(accepted.get(0).getLevel()).isEqualTo(Level.INFO);
      assertThat(accepted.get(0).getFormattedMessage()).contains("accepted");

      List<ILoggingEvent> sent = about(log, "OutboxWorker", saleId);
      assertThat(sent).isNotEmpty();
      ILoggingEvent delivery = sent.get(0);
      assertThat(delivery.getLevel()).isEqualTo(Level.INFO);
      assertThat(delivery.getFormattedMessage()).contains("APPLIED").containsPattern("\\d+ ms");
      assertThat(LogCapture.line(delivery)).contains(" INFO - Correlation: abc [");
      assertThat(delivery.getMDCPropertyMap()).doesNotContainKeys("method", "url");
      assertThat(MDC.get("traceId")).as("cleared after the pass").isNull();
    }
  }

  @Test
  void entryWithoutStoredTraceGetsAFreshCorrelationForThePass() {
    Setup setup = knownSlot();
    String saleId = accept(sale(setup));
    jdbc.update("UPDATE sale_outbox SET trace_id = NULL WHERE sale_id = ?::uuid", saleId);
    try (LogCapture log = new LogCapture()) {
      runOnce();

      List<ILoggingEvent> mine = about(log, "OutboxWorker", saleId);
      assertThat(mine).isNotEmpty();
      String id = mine.get(0).getMDCPropertyMap().get("traceId");
      assertThat(UUID.fromString(id)).isNotNull();
      assertThat(INVENTORY.decreaseCallsFor(saleId).get(0).traceId()).isEqualTo(id);
      assertThat(MDC.get("traceId")).isNull();
    }
  }

  @Test
  void retryIsAWarningAndReconciliationAWarningWithoutStackTrace() {
    Setup setup = knownSlot();
    String saleId = acceptWithTrace(sale(setup), setup.machineId(), "retry-1");
    try (LogCapture log = new LogCapture()) {
      INVENTORY.scriptDecrease(Reply.dropConnection());
      runOnce();

      List<ILoggingEvent> warn =
          about(log, "OutboxWorker", saleId).stream()
              .filter(e -> e.getLevel() == Level.WARN)
              .toList();
      assertThat(warn).isNotEmpty();
      assertThat(warn.get(0).getFormattedMessage()).contains("attempt 1");
      assertThat(LogCapture.line(warn.get(0))).contains("Correlation: retry-1");
      assertThat(warn.get(0).getThrowableProxy()).isNull();
    }
    makeDue(saleId);
    try (LogCapture log = new LogCapture()) {
      INVENTORY.scriptDecrease(Reply.error(404, "SLOT_NOT_FOUND"));

      runOnce();

      List<ILoggingEvent> events = about(log, "OutboxWorker", saleId);
      assertThat(events)
          .anyMatch(e ->
              e.getLevel() == Level.WARN
                  && e.getFormattedMessage().contains("NEEDS_RECONCILIATION"));
      assertThat(events).allMatch(e -> e.getThrowableProxy() == null);
    }
  }

  @Test
  void repeatedPostIsLoggedAsIdempotentDuplicate() {
    Map<String, Object> body = sale(knownSlot());
    String saleId = accept(body);
    try (LogCapture log = new LogCapture()) {
      assertThat(postSale(body).status()).isEqualTo(200);

      assertThat(about(log, "SaleService", saleId))
          .anyMatch(
              e -> e.getLevel() == Level.INFO && e.getFormattedMessage().contains("duplicate"));
    }
  }

  @Test
  void businessLogsHoldIdsOnly() {
    Setup setup = knownSlot();
    Map<String, Object> body = sale(setup);
    try (LogCapture log = new LogCapture()) {
      String saleId = acceptWithTrace(body, setup.machineId(), "priv-1");
      INVENTORY.scriptDecrease(Reply.applied());
      runOnce();
      assertThat(postSale(body).status()).isEqualTo(200);

      List<ILoggingEvent> mine = log.from(BUSINESS);
      assertThat(mine).anyMatch(e -> e.getFormattedMessage().contains(saleId));
      for (ILoggingEvent e : mine) {
        assertThat(LogCapture.line(e))
            .doesNotContain(
                GATEWAY_TOKEN, SALES_TOKEN, "@", "unitPricePaid", "paymentMethod", "{", "\"");
      }
    }
  }
}
