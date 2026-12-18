package si.vending.statusmonitor.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import si.vending.statusmonitor.support.AbstractApiTest;
import si.vending.statusmonitor.support.Http;

class ErrorBodyTest extends AbstractApiTest {

  @Test
  void unknownPathIs404InTheUniformBody() {
    assertError(get("/nothing/here"), 404, "NOT_FOUND");
    assertError(get("/v1/status"), 404, "NOT_FOUND");
  }

  @Test
  void wrongMethodIs405InTheUniformBody() {
    Http.Response put = Http.send(port, "PUT", "/status", null);
    assertError(put, 405, "METHOD_NOT_ALLOWED");
    assertError(Http.send(port, "DELETE", "/heartbeats/gateway", null), 405, "METHOD_NOT_ALLOWED");
    assertError(post("/status", "{}"), 405, "METHOD_NOT_ALLOWED");
  }

  @Test
  void incomingTraceIdIsEchoedAndAnInvalidOneReplaced() {
    Http.Response ok = get("/status", "X-Trace-Id", "abc-123");
    assertThat(ok.header("X-Trace-Id")).isEqualTo("abc-123");

    Http.Response bad = get("/status", "X-Trace-Id", "bad id with spaces");
    assertThat(bad.header("X-Trace-Id")).isNotEqualTo("bad id with spaces").isNotBlank();

    Http.Response error = get("/nothing", "X-Trace-Id", "trace-7");
    assertError(error, 404, "NOT_FOUND");
    assertThat(error.json().get("traceId")).isEqualTo("trace-7");
  }

  @Test
  void healthEndpointsAnswerWhenTheDatabaseIsUp() {
    assertThat(get("/health/live").status()).isEqualTo(200);
    assertThat(get("/health/ready").status()).isEqualTo(200);
  }

  @Test
  void responsesNeverEchoTheKey() {
    Http.Response response =
        post("/heartbeats", "{}", "X-Heartbeat-Key", "secret-value-that-must-not-leak");

    assertError(response, 401, "UNAUTHENTICATED");
    assertThat(response.body()).doesNotContain("secret-value-that-must-not-leak");
  }
}
