package si.vending.statusmonitor.core;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import si.vending.statusmonitor.support.AbstractApiTest;
import si.vending.statusmonitor.support.Http;

class CorsTest extends AbstractApiTest {

  @Test
  void getFromAnAllowedOriginCarriesTheCorsHeader() {
    for (String origin :
        new String[] {"http://localhost:5173", "http://127.0.0.1:5173", "https://localhost:5443"}) {
      Http.Response response = get("/status", "Origin", origin);

      assertThat(response.status()).isEqualTo(200);
      assertThat(response.header("Access-Control-Allow-Origin")).isEqualTo(origin);
      assertThat(response.header("Vary")).contains("Origin");
    }
  }

  @Test
  void otherOriginsGetNoCorsHeader() {
    for (String origin :
        new String[] {
          "http://evil.example", "http://localhost:5174", "null", "https://localhost:5173"
        }) {
      Http.Response response = get("/status", "Origin", origin);

      assertThat(response.header("Access-Control-Allow-Origin")).isNull();
    }
    assertThat(get("/status").header("Access-Control-Allow-Origin")).isNull();
  }

  @Test
  void neverWildcardAndNeverCredentials() {
    Http.Response response = get("/status", "Origin", ALLOWED_ORIGIN);

    assertThat(response.header("Access-Control-Allow-Origin")).isNotEqualTo("*");
    assertThat(response.header("Access-Control-Allow-Credentials")).isNull();
  }

  @Test
  void preflightAllowsOnlyGet() {
    Http.Response getPreflight =
        Http.send(
            port,
            "OPTIONS",
            "/status",
            null,
            "Origin",
            ALLOWED_ORIGIN,
            "Access-Control-Request-Method",
            "GET");
    assertThat(getPreflight.status()).isEqualTo(204);
    assertThat(getPreflight.header("Access-Control-Allow-Origin")).isEqualTo(ALLOWED_ORIGIN);
    assertThat(getPreflight.header("Access-Control-Allow-Methods")).isEqualTo("GET");

    for (String method : new String[] {"POST", "PUT", "DELETE"}) {
      Http.Response preflight =
          Http.send(
              port,
              "OPTIONS",
              "/heartbeats",
              null,
              "Origin",
              ALLOWED_ORIGIN,
              "Access-Control-Request-Method",
              method);
      assertThat(preflight.header("Access-Control-Allow-Origin")).isNull();
    }
  }

  @Test
  void preflightFromAForeignOriginGetsNoHeader() {
    Http.Response response =
        Http.send(
            port,
            "OPTIONS",
            "/status",
            null,
            "Origin",
            "http://evil.example",
            "Access-Control-Request-Method",
            "GET");

    assertThat(response.header("Access-Control-Allow-Origin")).isNull();
  }
}
