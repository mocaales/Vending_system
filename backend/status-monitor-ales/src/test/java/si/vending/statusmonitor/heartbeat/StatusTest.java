package si.vending.statusmonitor.heartbeat;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import si.vending.statusmonitor.support.AbstractApiTest;
import si.vending.statusmonitor.support.Http;

class StatusTest extends AbstractApiTest {

  private static final List<String> EXPECTED =
      List.of(
          "gateway",
          "inventory-service",
          "log-service",
          "machine-service",
          "monitoring-service",
          "product-service",
          "sales-service");

  @SuppressWarnings("unchecked")
  private Map<String, Object> entry(String name) {
    Http.Response response = get("/status");
    assertThat(response.status()).isEqualTo(200);
    List<Map<String, Object>> list = (List<Map<String, Object>>) response.json().get("storitve");
    return list.stream().filter(e -> name.equals(e.get("imeStoritve"))).findFirst().orElseThrow();
  }

  @Test
  @SuppressWarnings("unchecked")
  void emptyDatabaseListsAllSevenExpectedServicesAsDownSortedByName() {
    Http.Response response = get("/status");

    assertThat(response.status()).isEqualTo(200);
    Map<String, Object> body = response.json();
    assertThat(body.keySet()).containsExactlyInAnyOrder("cas", "pragSekund", "storitve");
    assertThat(body.get("cas")).isEqualTo("2026-12-18T10:00:00Z");
    assertThat(body.get("pragSekund")).isEqualTo(90);
    List<Map<String, Object>> list = (List<Map<String, Object>>) body.get("storitve");
    assertThat(list).extracting(e -> e.get("imeStoritve")).containsExactlyElementsOf(EXPECTED);
    for (Map<String, Object> e : list) {
      assertThat(e.keySet())
          .containsExactlyInAnyOrder("imeStoritve", "status", "zadnjiHeartbeat", "odzivniCasMs");
      assertThat(e.get("status")).isEqualTo("DOWN");
      assertThat(e.get("zadnjiHeartbeat")).isNull();
      assertThat(e.get("odzivniCasMs")).isNull();
    }
  }

  @Test
  void ninetySecondsAfterTheLastHeartbeatIsStillUpAndLaterIsDown() {
    heartbeat("gateway", "UP", 12);

    clock.advance(Duration.ofSeconds(90));
    assertThat(entry("gateway").get("status")).isEqualTo("UP");

    clock.advance(Duration.ofMillis(1));
    Map<String, Object> down = entry("gateway");
    assertThat(down.get("status")).isEqualTo("DOWN");
    assertThat(down.get("zadnjiHeartbeat")).isEqualTo("2026-12-18T10:00:00Z");
    assertThat(down.get("odzivniCasMs")).isEqualTo(12);

    heartbeat("gateway", "UP", 20);
    Map<String, Object> up = entry("gateway");
    assertThat(up.get("status")).isEqualTo("UP");
    assertThat(up.get("zadnjiHeartbeat")).isEqualTo("2026-12-18T10:01:30.001Z");
    assertThat(up.get("odzivniCasMs")).isEqualTo(20);
  }

  @Test
  void aReportedDownCountsImmediatelyAndTheNewestHeartbeatWins() {
    heartbeat("log-service", "UP", 5);
    clock.advance(Duration.ofSeconds(1));
    heartbeat("log-service", "DOWN", 900);

    Map<String, Object> e = entry("log-service");
    assertThat(e.get("status")).isEqualTo("DOWN");
    assertThat(e.get("odzivniCasMs")).isEqualTo(900);

    clock.advance(Duration.ofSeconds(1));
    heartbeat("log-service", "UP", 6);
    assertThat(entry("log-service").get("status")).isEqualTo("UP");
  }

  @Test
  void detailShowsLastHeartbeatReportedStatusAndAge() {
    heartbeat("sales-service", "DOWN", 77);
    clock.advance(Duration.ofSeconds(30));

    Http.Response response = get("/status/sales-service");

    assertThat(response.status()).isEqualTo(200);
    Map<String, Object> d = response.json();
    assertThat(d.keySet())
        .containsExactlyInAnyOrder(
            "imeStoritve",
            "status",
            "zadnjiHeartbeat",
            "odzivniCasMs",
            "zadnjiJavljeniStatus",
            "starostSekund",
            "pragSekund");
    assertThat(d.get("imeStoritve")).isEqualTo("sales-service");
    assertThat(d.get("status")).isEqualTo("DOWN");
    assertThat(d.get("zadnjiJavljeniStatus")).isEqualTo("DOWN");
    assertThat(d.get("zadnjiHeartbeat")).isEqualTo("2026-12-18T10:00:00Z");
    assertThat(d.get("odzivniCasMs")).isEqualTo(77);
    assertThat(d.get("starostSekund")).isEqualTo(30);
    assertThat(d.get("pragSekund")).isEqualTo(90);
  }

  @Test
  void expectedButSilentServiceHasDetailWithNulls() {
    Http.Response response = get("/status/product-service");

    assertThat(response.status()).isEqualTo(200);
    Map<String, Object> d = response.json();
    assertThat(d.get("imeStoritve")).isEqualTo("product-service");
    assertThat(d.get("status")).isEqualTo("DOWN");
    assertThat(d.get("zadnjiHeartbeat")).isNull();
    assertThat(d.get("odzivniCasMs")).isNull();
    assertThat(d.get("zadnjiJavljeniStatus")).isNull();
    assertThat(d.get("starostSekund")).isNull();
    assertThat(d.get("pragSekund")).isEqualTo(90);
  }

  @Test
  void unknownNameIs404ButAnUnexpectedRecordedNameIsKnown() {
    assertError(get("/status/nobody"), 404, "SERVICE_NOT_FOUND");

    heartbeat("nobody", "UP", 1);

    assertThat(get("/status/nobody").status()).isEqualTo(200);
    assertThat(entry("nobody").get("status")).isEqualTo("UP");
  }

  @Test
  void malformedNameIs422() {
    assertError(get("/status/Bad_Name"), 422, "VALIDATION_ERROR");
  }

  @Test
  void statusIsPublic() {
    assertThat(get("/status").status()).isEqualTo(200);
    assertThat(get("/status/gateway").status()).isEqualTo(200);
  }
}
