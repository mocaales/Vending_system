package si.vending.statusmonitor.core;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import si.vending.statusmonitor.support.AbstractApiTest;
import si.vending.statusmonitor.support.Http;

/**
 * The committed openapi.yaml is the contract: it is served, used by Swagger UI and matches code.
 */
class OpenApiTest extends AbstractApiTest {

  private static final Set<String> METHODS = Set.of("get", "put", "post", "delete");

  @SuppressWarnings("unchecked")
  private static Map<String, Object> committed() throws Exception {
    return new Yaml().load(Files.readString(Path.of("openapi.yaml")));
  }

  @Test
  void openApiJsonEqualsTheCommittedYaml() throws Exception {
    Http.Response response = get("/openapi.json");

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.header("Content-Type")).contains("application/json");
    assertThat(response.json()).isEqualTo(committed());
  }

  @Test
  @SuppressWarnings("unchecked")
  void contractHasTheFourCallsARelativeServerAndTheKeyScheme() throws Exception {
    Map<String, Object> spec = committed();

    assertThat(((Map<String, Object>) spec.get("paths")).keySet())
        .containsExactlyInAnyOrder(
            "/heartbeats", "/status", "/status/{imeStoritve}", "/heartbeats/{imeStoritve}");
    Map<String, Object> server = ((java.util.List<Map<String, Object>>) spec.get("servers")).get(0);
    assertThat((String) server.get("url")).startsWith("/");
    Map<String, Object> schemes =
        (Map<String, Object>) ((Map<String, Object>) spec.get("components")).get("securitySchemes");
    Map<String, Object> scheme = (Map<String, Object>) schemes.values().iterator().next();
    assertThat(scheme.get("type")).isEqualTo("apiKey");
    assertThat(scheme.get("in")).isEqualTo("header");
    assertThat(scheme.get("name")).isEqualTo("X-Heartbeat-Key");
  }

  @Test
  void swaggerUiIsServedAtDocsAndLoadsTheCommittedSpec() {
    Http.Response docs = get("/docs");
    // /docs either serves the page or redirects to it; follow one hop by hand.
    Http.Response page =
        docs.status() / 100 == 3
            ? get(java.net.URI.create(docs.header("Location")).getPath())
            : docs;
    assertThat(page.status()).isEqualTo(200);
    assertThat(page.body()).containsIgnoringCase("swagger");

    Http.Response config = get("/v3/api-docs/swagger-config");
    assertThat(config.status()).isEqualTo(200);
    assertThat(config.body()).contains("/openapi.json");
  }

  @Test
  @SuppressWarnings("unchecked")
  void runtimeSpecHasTheSameOperationsIdsAndResponseCodesAsTheCommittedFile() throws Exception {
    assertThat(operations(get("/v3/api-docs").json())).isEqualTo(operations(committed()));
  }

  @SuppressWarnings("unchecked")
  private static Set<String> operations(Map<String, Object> spec) {
    Set<String> result = new TreeSet<>();
    ((Map<String, Map<String, Object>>) spec.get("paths"))
        .forEach((path, item) ->
            item.forEach((method, operation) -> {
              if (!METHODS.contains(method)) {
                return;
              }
              Map<String, Object> op = (Map<String, Object>) operation;
              Map<String, Object> responses = (Map<String, Object>) op.get("responses");
              result.add(
                  method.toUpperCase()
                      + " "
                      + path
                      + " "
                      + op.get("operationId")
                      + " "
                      + new TreeSet<>(responses.keySet()));
            }));
    return result;
  }
}
