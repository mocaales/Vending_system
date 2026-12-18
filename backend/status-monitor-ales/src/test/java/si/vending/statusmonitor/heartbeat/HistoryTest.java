package si.vending.statusmonitor.heartbeat;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import si.vending.statusmonitor.support.AbstractApiTest;
import si.vending.statusmonitor.support.Http;

class HistoryTest extends AbstractApiTest {

  private void seed(String name, int count) {
    for (int i = 1; i <= count; i++) {
      clock.advance(Duration.ofSeconds(1));
      heartbeat(name, "UP", i);
    }
  }

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> items(Http.Response response) {
    return (List<Map<String, Object>>) response.json().get("items");
  }

  @Test
  void newestFirstWithPaging() {
    seed("gateway", 5);
    seed("sales-service", 2);

    Http.Response response = get("/heartbeats/gateway?limit=2&offset=1");

    assertThat(response.status()).isEqualTo(200);
    Map<String, Object> body = response.json();
    assertThat(body.keySet()).containsExactlyInAnyOrder("items", "total", "limit", "offset");
    assertThat(body.get("total")).isEqualTo(5);
    assertThat(body.get("limit")).isEqualTo(2);
    assertThat(body.get("offset")).isEqualTo(1);
    List<Map<String, Object>> items = items(response);
    assertThat(items).extracting(i -> i.get("odzivniCasMs")).containsExactly(4, 3);
    assertThat(items.get(0).keySet())
        .containsExactlyInAnyOrder("id", "imeStoritve", "status", "odzivniCasMs", "prejetOb");
    assertThat(items.get(0).get("imeStoritve")).isEqualTo("gateway");
  }

  @Test
  void defaultsAre100AndZero() {
    seed("gateway", 3);

    Map<String, Object> body = get("/heartbeats/gateway").json();

    assertThat(body.get("limit")).isEqualTo(100);
    assertThat(body.get("offset")).isEqualTo(0);
    assertThat(body.get("total")).isEqualTo(3);
  }

  @Test
  void limitBoundsAreAcceptedAt1And1000() {
    assertThat(get("/heartbeats/gateway?limit=1").status()).isEqualTo(200);
    assertThat(get("/heartbeats/gateway?limit=1000").status()).isEqualTo(200);
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "limit=0",
        "limit=1001",
        "limit=-1",
        "limit=abc",
        "limit=",
        "limit=1.5",
        "limit=99999999999999999999",
        "offset=-1",
        "offset=abc",
        "offset=99999999999999999999",
        "limit=1&limit=2"
      })
  void invalidPagingIs422(String query) {
    assertError(get("/heartbeats/gateway?" + query), 422, "VALIDATION_ERROR");
  }

  @Test
  void offsetBeyondTheEndIsAnEmptyPage() {
    seed("gateway", 2);

    Http.Response response = get("/heartbeats/gateway?offset=50");

    assertThat(response.status()).isEqualTo(200);
    assertThat(items(response)).isEmpty();
    assertThat(response.json().get("total")).isEqualTo(2);
  }

  @Test
  void expectedButSilentServiceHasEmptyHistoryAndUnknownNameIs404() {
    Http.Response silent = get("/heartbeats/log-service");

    assertThat(silent.status()).isEqualTo(200);
    assertThat(items(silent)).isEmpty();
    assertThat(silent.json().get("total")).isEqualTo(0);

    assertError(get("/heartbeats/nobody"), 404, "SERVICE_NOT_FOUND");
    assertError(get("/heartbeats/Bad_Name"), 422, "VALIDATION_ERROR");
  }
}
