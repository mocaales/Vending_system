package si.vending.machine.machine;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.spi.ILoggingEvent;
import java.util.List;
import org.junit.jupiter.api.Test;
import si.vending.machine.core.support.Http;
import si.vending.machine.core.support.LogCapture;
import si.vending.machine.machine.support.InventoryStub.Mode;
import si.vending.machine.machine.support.MachineApiTest;

/** Business events of the Machine service in the log (issue #199): ids only, no secrets. */
class BusinessLogTest extends MachineApiTest {

  private static final String[] BUSINESS = {"MachineService", "InventoryClient"};

  private static boolean has(List<ILoggingEvent> events, Level level, String... parts) {
    return events.stream()
        .anyMatch(e ->
            e.getLevel() == level
                && java.util.Arrays.stream(parts).allMatch(e.getFormattedMessage()::contains));
  }

  @Test
  void machineLifecycleAndKeysAreLoggedWithIdsOnly() {
    try (LogCapture log = new LogCapture()) {
      String id = newMachine(1);
      assertThat(setStatus(id, "SERVICE").status()).isEqualTo(200);
      Http.Response key = post("/v1/machines/" + id + "/keys", "{}", operator());
      assertThat(key.status()).isEqualTo(201);
      String keyId = (String) key.json().get("keyId");
      String secret = (String) key.json().get("machineKey");
      assertThat(delete("/v1/machines/" + id + "/keys/" + keyId, operator()).status())
          .isEqualTo(204);
      assertThat(retire(id).status()).isEqualTo(204);

      List<ILoggingEvent> mine = log.from(BUSINESS);
      assertThat(has(mine, Level.INFO, "Machine " + id, "created")).isTrue();
      assertThat(has(mine, Level.INFO, "Machine " + id, "ACTIVE", "SERVICE")).isTrue();
      assertThat(has(mine, Level.INFO, "Key " + keyId, "issued", id)).isTrue();
      assertThat(has(mine, Level.INFO, "Key " + keyId, "revoked", id)).isTrue();
      assertThat(has(mine, Level.INFO, "Machine " + id, "retired")).isTrue();
      for (ILoggingEvent e : mine) {
        assertThat(LogCapture.line(e)).doesNotContain(secret, GATEWAY_TOKEN, "@");
      }
    }
  }

  @Test
  void inventoryCallIsLoggedWithTargetStatusAndDuration() {
    String id = newMachine(1);
    try (LogCapture log = new LogCapture()) {
      assertThat(retire(id).status()).isEqualTo(204);

      List<ILoggingEvent> calls =
          log.from("InventoryClient").stream()
              .filter(e -> e.getFormattedMessage().contains(id))
              .toList();
      assertThat(calls).hasSize(1);
      assertThat(calls.get(0).getLevel()).isEqualTo(Level.INFO);
      assertThat(calls.get(0).getFormattedMessage())
          .contains("inventory")
          .containsPattern("\\b(200|404)\\b")
          .containsPattern("\\d+ ms");
    }
  }

  @Test
  void failingInventoryIsAWarningWithCodeAndNoResponseBody() {
    String id = newMachine(1);
    INVENTORY.setMode(id, Mode.SERVER_ERROR);
    try (LogCapture log = new LogCapture()) {
      assertThat(retire(id).status()).isEqualTo(503);

      List<ILoggingEvent> warn =
          log.from("InventoryClient").stream().filter(e -> e.getLevel() == Level.WARN).toList();
      assertThat(warn).isNotEmpty();
      assertThat(warn.get(0).getFormattedMessage())
          .contains("500")
          .contains("INVENTORY_UNAVAILABLE");
      assertThat(warn).allMatch(e -> e.getThrowableProxy() == null);
    }
  }
}
