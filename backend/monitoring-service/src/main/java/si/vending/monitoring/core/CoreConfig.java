package si.vending.monitoring.core;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@EnableConfigurationProperties(ServiceTokens.class)
public class CoreConfig implements WebMvcConfigurer {

  private final ServiceTokens tokens;
  private final OperatorJwtVerifier verifier;

  public CoreConfig(ServiceTokens tokens, @Value("${JWT_SECRET}") String jwtSecret) {
    this.verifier = new OperatorJwtVerifier(jwtSecret);
    this.tokens = tokens;
  }

  @Override
  public void addInterceptors(InterceptorRegistry registry) {
    registry.addInterceptor(new ServiceTokenInterceptor(tokens, verifier));
  }
}
