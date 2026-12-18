package si.vending.statusmonitor.core;

import io.swagger.v3.oas.annotations.Hidden;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

/**
 * Serves the committed {@code openapi.yaml} (the contract) as JSON; Swagger UI loads it from here.
 * springdoc's code-derived document stays at {@code /v3/api-docs} and is only compared with the
 * contract in tests.
 */
@Hidden
@RestController
public class OpenApiController {

  private final Map<String, Object> contract = load();

  @GetMapping(value = "/openapi.json", produces = MediaType.APPLICATION_JSON_VALUE)
  public Map<String, Object> openApi() {
    return contract;
  }

  private static Map<String, Object> load() {
    try (InputStream in = new ClassPathResource("openapi.yaml").getInputStream()) {
      return new Yaml(new SafeConstructor(new LoaderOptions())).load(in);
    } catch (IOException e) {
      throw new UncheckedIOException("openapi.yaml is missing from the classpath", e);
    }
  }
}
