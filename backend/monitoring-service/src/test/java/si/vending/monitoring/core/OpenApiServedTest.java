package si.vending.monitoring.core;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.yaml.snakeyaml.Yaml;
import si.vending.monitoring.core.support.AbstractApiTest;

/** {@code /openapi.json} is the committed {@code openapi.yaml}, not the code-derived spec. */
class OpenApiServedTest extends AbstractApiTest {

  @Test
  void openApiJsonEqualsCommittedYaml() throws Exception {
    Map<String, Object> committed = new Yaml().load(Files.readString(Path.of("openapi.yaml")));

    var response = get("/openapi.json");

    assertThat(response.status()).isEqualTo(200);
    assertThat(response.header("Content-Type")).contains("application/json");
    assertThat(response.json()).isEqualTo(committed);
  }
}
