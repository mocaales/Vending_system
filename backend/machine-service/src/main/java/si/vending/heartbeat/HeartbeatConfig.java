package si.vending.heartbeat;

import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.event.EventListener;

/** Registered with {@code @Import} on the application class (the package is outside its scan). */
@Configuration
@EnableConfigurationProperties(HeartbeatProperties.class)
public class HeartbeatConfig {

  @Bean(destroyMethod = "stop")
  HeartbeatSender heartbeatSender(
      @Value("${spring.application.name}") String serviceName,
      HeartbeatProperties properties,
      DataSource dataSource) {
    return new HeartbeatSender(serviceName, properties, dataSource);
  }

  @EventListener(ApplicationReadyEvent.class)
  void startHeartbeat(ApplicationReadyEvent event) {
    event.getApplicationContext().getBean(HeartbeatSender.class).start();
  }
}
