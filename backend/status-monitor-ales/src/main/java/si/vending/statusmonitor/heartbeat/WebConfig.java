package si.vending.statusmonitor.heartbeat;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import si.vending.statusmonitor.core.Migrations;
import si.vending.statusmonitor.core.StartupGateInterceptor;

@Configuration
public class WebConfig implements WebMvcConfigurer {

  private final HeartbeatProperties properties;
  private final Migrations migrations;

  public WebConfig(HeartbeatProperties properties, Migrations migrations) {
    this.properties = properties;
    this.migrations = migrations;
  }

  @Override
  public void addInterceptors(InterceptorRegistry registry) {
    registry
        .addInterceptor(new StartupGateInterceptor(migrations::isDone))
        .addPathPatterns("/status/**", "/status", "/heartbeats", "/heartbeats/**", "/health/ready");
    registry
        .addInterceptor(new HeartbeatKeyInterceptor(properties.apiKey()))
        .addPathPatterns("/heartbeats");
  }
}
