package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import si.vending.monitoring.core.support.AbstractApiTest;

class OperatorJwtOpenApiTest extends AbstractApiTest {
  @Test
  @SuppressWarnings("unchecked")
  void operatorSecurityMatchesRuntime() throws Exception {
    Map<String, Object> spec = new Yaml().load(Files.readString(Path.of("openapi.yaml")));
    Map<String, Object> runtime = get("/openapi.json").json();
    for (var document : List.of(spec, runtime)) {
      var components = (Map<String, Object>) document.get("components");
      var schemes = (Map<String, Object>) components.get("securitySchemes");
      assertThat(schemes).containsKey("BearerAuth");
      assertThat((Map<String, Object>) schemes.get("BearerAuth"))
          .containsEntry("type", "http")
          .containsEntry("scheme", "bearer")
          .containsEntry("bearerFormat", "JWT");
    }
    var paths = (Map<String, Map<String, Object>>) spec.get("paths");
    var runtimePaths = (Map<String, Map<String, Object>>) runtime.get("paths");
    for (var path : paths.entrySet())
      for (var method : path.getValue().entrySet()) {
        if (!List.of("get", "post", "put", "delete").contains(method.getKey())) continue;
        var op = (Map<String, Object>) method.getValue();
        var security =
            (List<Map<String, Object>>) op.getOrDefault("security", spec.get("security"));
        if (security == null || security.stream().noneMatch(r -> r.containsKey("OperatorId")))
          continue;
        var operator =
            security.stream().filter(r -> r.containsKey("OperatorId")).findFirst().orElseThrow();
        assertThat(operator.keySet())
            .containsExactlyInAnyOrder("OperatorId", "BearerAuth", "ServiceToken");
        var runtimeOp = (Map<String, Object>) runtimePaths.get(path.getKey()).get(method.getKey());
        assertThat((List<Map<String, Object>>) runtimeOp.get("security")).contains(operator);
      }
  }
}
