package si.vending.monitoring.alert;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import si.vending.monitoring.alert.support.AlertApiTest;
import si.vending.monitoring.core.support.Http;

/** #153: POST /v1/alerts with type EXPIRING_SOON; versions are independent per (machine, type). */
class AlertExpiringSoonTest extends AlertApiTest {

  private final String machine = newMachine();
  private final String milk = newProduct();
  private final String eggs = newProduct();

  private static String expiring(
      String code, String productId, String batch, String date, int qty) {
    return """
    {"slotCode":"%s","productId":"%s","batchCode":"%s","expiryDate":"%s","quantity":%d}\
    """
        .formatted(code, productId, batch, date, qty);
  }

  private Http.Response expiringReport(long version, String... slots) {
    return post(
        "/v1/alerts",
        """
        {"machineId":"%s","type":"EXPIRING_SOON","version":%d,"slots":[%s]}\
        """
            .formatted(machine, version, String.join(",", slots)),
        inventory());
  }

  @Test
  void reportLifecycleOpenedUpdatedIgnoredResolved() {
    Http.Response opened = expiringReport(1, expiring("A1", milk, "L-7", "2026-12-08", 4));
    assertThat(opened.status()).isEqualTo(201);
    assertThat(opened.json()).containsEntry("outcome", "OPENED");
    Map<String, Object> alert = alertOf(opened);
    assertThat(alert).containsEntry("type", "EXPIRING_SOON").containsEntry("status", "ACTIVE");
    assertThat(alert.get("slots"))
        .isEqualTo(
            List.of(
                Map.of(
                    "slotCode",
                    "A1",
                    "productId",
                    milk,
                    "batchCode",
                    "L-7",
                    "expiryDate",
                    "2026-12-08",
                    "quantity",
                    4)));

    Http.Response updated =
        expiringReport(
            2,
            expiring("A1", milk, "L-7", "2026-12-08", 3),
            expiring("B2", eggs, "E-1", "2026-12-07", 6));
    assertThat(updated.status()).isEqualTo(200);
    assertThat(updated.json()).containsEntry("outcome", "UPDATED");
    assertThat(alertOf(updated)).containsEntry("id", alert.get("id"));
    assertThat((List<?>) alertOf(updated).get("slots")).hasSize(2);

    Http.Response stale = expiringReport(2, expiring("A1", milk, "L-7", "2026-12-08", 1));
    assertThat(stale.json()).containsEntry("outcome", "IGNORED");

    Http.Response resolved = expiringReport(3);
    assertThat(resolved.json()).containsEntry("outcome", "RESOLVED");
    assertThat(alertOf(resolved))
        .containsEntry("status", "RESOLVED")
        .containsEntry("resolution", "AUTO");
    assertThat(expiringReport(4).json()).containsEntry("outcome", "NO_CHANGE");
  }

  @Test
  void versionsAreIndependentPerType() {
    assertThat(expiringReport(5, expiring("A1", milk, "L-7", "2026-12-08", 4)).status())
        .isEqualTo(201);
    // LOW_STOCK of the same machine starts its own counter
    Http.Response low = report(machine, 1, slot("A1", milk, 1, 3));
    assertThat(low.status()).isEqualTo(201);
    assertThat(low.json()).containsEntry("outcome", "OPENED");
    assertThat(alertsOf(machine)).hasSize(2);
    assertThat(report(machine, 1, slot("A1", milk, 0, 3)).json())
        .containsEntry("outcome", "IGNORED");
    assertThat(expiringReport(5, expiring("A1", milk, "L-7", "2026-12-08", 1)).json())
        .containsEntry("outcome", "IGNORED");
  }

  @Test
  void manualResolutionIsRefusedAndTheTypeFilterWorks() {
    Map<String, Object> alert =
        alertOf(expiringReport(1, expiring("A1", milk, "L-7", "2026-12-08", 4)));
    openLowStock(machine, 1, slot("A1", milk, 1, 3));

    Http.Response resolve = resolve(alert.get("id"), null);
    assertThat(resolve.status()).isEqualTo(409);
    assertThat(resolve.json()).containsEntry("code", "ALERT_TYPE_NOT_RESOLVABLE");

    Http.Response list = listAlerts("machineId=" + machine + "&type=EXPIRING_SOON");
    assertThat(list.status()).isEqualTo(200);
    assertThat(list.items()).hasSize(1);
    assertThat(((Map<?, ?>) list.items().get(0)).get("id")).isEqualTo(alert.get("id"));
  }

  @Test
  void invalidSlotsAreRejected() {
    assertThat(expiringReport(1, expiring("A1", milk, "L-7", "2026-13-40", 4)).status())
        .isEqualTo(422);
    assertThat(expiringReport(1, expiring("A1", milk, "", "2026-12-08", 4)).status())
        .isEqualTo(422);
    String withThreshold =
        "{\"slotCode\":\"A1\",\"productId\":\""
            + milk
            + "\",\"batchCode\":\"L\",\"expiryDate\":\"2026-12-08\",\"quantity\":1,\"lowStockThreshold\":2}";
    assertThat(expiringReport(1, withThreshold).status()).isEqualTo(422);
    assertThat(
            report(
                    machine,
                    1,
                    "{\"slotCode\":\"A1\",\"productId\":\""
                        + milk
                        + "\",\"batchCode\":\"L\",\"expiryDate\":\"2026-12-08\",\"quantity\":1}")
                .status())
        .isEqualTo(422);
  }
}
