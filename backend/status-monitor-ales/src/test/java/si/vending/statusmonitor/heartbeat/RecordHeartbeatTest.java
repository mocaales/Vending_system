package si.vending.statusmonitor.heartbeat;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Timestamp;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import si.vending.statusmonitor.support.AbstractApiTest;
import si.vending.statusmonitor.support.Http;
import si.vending.statusmonitor.support.MutableClock;

class RecordHeartbeatTest extends AbstractApiTest {

  private static final String BODY =
      "{\"imeStoritve\":\"sales-service\",\"status\":\"UP\",\"odzivniCasMs\":42}";

  @Test
  void validHeartbeatIsStoredAndTimestampedByTheMonitor() {
    Http.Response response = send(BODY);

    assertThat(response.status()).isEqualTo(201);
    Map<String, Object> out = response.json();
    assertThat(out.keySet())
        .containsExactlyInAnyOrder("id", "imeStoritve", "status", "odzivniCasMs", "prejetOb");
    assertThat(out.get("imeStoritve")).isEqualTo("sales-service");
    assertThat(out.get("status")).isEqualTo("UP");
    assertThat(out.get("odzivniCasMs")).isEqualTo(42);
    assertThat(out.get("prejetOb")).isEqualTo("2026-12-18T10:00:00Z");
    assertThat(out.get("id")).isInstanceOf(Number.class);

    Map<String, Object> row =
        jdbc.sql("SELECT ime_storitve, status, odzivni_cas_ms, prejet_ob FROM heartbeat")
            .query()
            .singleRow();
    assertThat(row.get("ime_storitve")).isEqualTo("sales-service");
    assertThat(row.get("status")).isEqualTo("UP");
    assertThat(row.get("odzivni_cas_ms")).isEqualTo(42);
    assertThat(((Timestamp) row.get("prejet_ob")).toInstant()).isEqualTo(MutableClock.START);
  }

  @Test
  void senderTimestampIsNotAccepted() {
    Http.Response response =
        send(
            "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":1,"
                + "\"prejetOb\":\"2000-01-01T00:00:00Z\"}");

    assertError(response, 422, "VALIDATION_ERROR");
  }

  @Test
  void missingOrWrongKeyIs401AndStoresNothing() {
    assertError(post("/heartbeats", BODY), 401, "UNAUTHENTICATED");
    assertError(post("/heartbeats", BODY, "X-Heartbeat-Key", "wrong"), 401, "UNAUTHENTICATED");
    assertError(post("/heartbeats", BODY, "X-Heartbeat-Key", ""), 401, "UNAUTHENTICATED");
    assertError(post("/heartbeats", BODY, "X-Heartbeat-Key", KEY + "x"), 401, "UNAUTHENTICATED");

    assertThat(jdbc.sql("SELECT count(*) FROM heartbeat").query(Long.class).single()).isZero();
  }

  @Test
  void authenticationIsCheckedBeforeTheBody() {
    assertError(post("/heartbeats", "not json"), 401, "UNAUTHENTICATED");
  }

  @ParameterizedTest
  @ValueSource(
      strings = {
        "",
        "not json",
        "[]",
        "null",
        "\"text\"",
        "{}",
        "{\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\"}",
        "{\"imeStoritve\":null,\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":null,\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":null}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"MAYBE\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"up\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":1,\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":true,\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":42.5}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":42.0}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":\"42\"}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":true}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":-1}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":600001}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":99999999999999999999}",
        "{\"imeStoritve\":5,\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"\",\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"Gateway\",\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"-gateway\",\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gate way\",\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"../x\",\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"a1234567890123456789012345678901234567890123456789012345678901234\","
            + "\"status\":\"UP\",\"odzivniCasMs\":1}",
        "{\"imeStoritve\":\"gateway\",\"status\":\"UP\",\"odzivniCasMs\":1,\"extra\":1}"
      })
  void invalidBodyIs422AndStoresNothing(String body) {
    assertError(send(body), 422, "VALIDATION_ERROR");

    assertThat(jdbc.sql("SELECT count(*) FROM heartbeat").query(Long.class).single()).isZero();
  }

  @Test
  void boundaryValuesAreAccepted() {
    assertThat(heartbeat("a", "DOWN", 0).status()).isEqualTo(201);
    assertThat(heartbeat("a" + "1".repeat(62), "UP", 600000).status()).isEqualTo(201);
    List<Timestamp> rows =
        jdbc.sql("SELECT prejet_ob FROM heartbeat").query(Timestamp.class).list();
    assertThat(rows).hasSize(2);
  }

  @Test
  void wrongContentTypeIs422() {
    Http.Response response =
        Http.send(
            port,
            "POST",
            "/heartbeats",
            BODY,
            "X-Heartbeat-Key",
            KEY,
            "Content-Type",
            "text/plain");

    assertError(response, 422, "VALIDATION_ERROR");
  }

  @Test
  void heartbeatsWithoutNameIsNotAnEndpointForGet() {
    assertError(get("/heartbeats"), 405, "METHOD_NOT_ALLOWED");
  }
}
