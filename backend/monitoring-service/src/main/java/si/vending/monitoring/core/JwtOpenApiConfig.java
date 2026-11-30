package si.vending.monitoring.core;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import java.util.ArrayList;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.AnnotatedElementUtils;

@Configuration
public class JwtOpenApiConfig {
  @Bean
  OpenApiCustomizer callerSecuritySchemes() {
    return api -> {
      if (api.getComponents() == null) api.setComponents(new Components());
      api.getComponents()
          .addSecuritySchemes(
              "BearerAuth",
              new SecurityScheme()
                  .type(SecurityScheme.Type.HTTP)
                  .scheme("bearer")
                  .bearerFormat("JWT"));
      api.getComponents().addSecuritySchemes("ServiceToken", header("X-Service-Token"));
      api.getComponents().addSecuritySchemes("OperatorId", header("X-Operator-Id"));
      api.getComponents().addSecuritySchemes("MachineId", header("X-Machine-Id"));
    };
  }

  private static SecurityScheme header(String name) {
    return new SecurityScheme()
        .type(SecurityScheme.Type.APIKEY)
        .in(SecurityScheme.In.HEADER)
        .name(name);
  }

  @Bean
  OperationCustomizer callerSecurityRequirements() {
    return (op, handler) -> {
      AllowedCallers allowed =
          AnnotatedElementUtils.findMergedAnnotation(handler.getMethod(), AllowedCallers.class);
      if (allowed == null)
        allowed =
            AnnotatedElementUtils.findMergedAnnotation(handler.getBeanType(), AllowedCallers.class);
      if (allowed == null) return op;
      var requirements = new ArrayList<SecurityRequirement>();
      if (allowed.operator())
        requirements.add(
            new SecurityRequirement()
                .addList("OperatorId")
                .addList("ServiceToken")
                .addList("BearerAuth"));
      if (allowed.machine())
        requirements.add(new SecurityRequirement().addList("MachineId").addList("ServiceToken"));
      if (allowed.value().length > 0)
        requirements.add(new SecurityRequirement().addList("ServiceToken"));
      op.setSecurity(requirements);
      return op;
    };
  }
}
