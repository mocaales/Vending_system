package si.vending.machine;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Import;
import si.vending.heartbeat.HeartbeatConfig;

@SpringBootApplication
@Import(HeartbeatConfig.class)
public class MachineServiceApplication {

  public static void main(String[] args) {
    SpringApplication.run(MachineServiceApplication.class, args);
  }
}
