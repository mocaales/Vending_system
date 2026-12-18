package si.vending.statusmonitor.heartbeat;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import si.vending.statusmonitor.support.AbstractApiTest;

class RetentionTest extends AbstractApiTest {

  @Autowired RetentionJob retention;

  private long count() {
    return jdbc.sql("SELECT count(*) FROM heartbeat").query(Long.class).single();
  }

  @Test
  void recordsOlderThanHistoryDaysAreDeletedAndNewerKept() {
    heartbeat("gateway", "UP", 1); // at START
    clock.advance(Duration.ofDays(3));
    heartbeat("gateway", "UP", 2); // START + 3 d

    // START + 7 d: the first record is exactly 7 days old and stays; the next ms it goes.
    clock.set(clockStartPlus(Duration.ofDays(7)));
    assertThat(retention.purge()).isZero();
    assertThat(count()).isEqualTo(2);

    clock.advance(Duration.ofMillis(1));
    assertThat(retention.purge()).isEqualTo(1);
    assertThat(count()).isEqualTo(1);
    assertThat(jdbc.sql("SELECT odzivni_cas_ms FROM heartbeat").query(Integer.class).single())
        .isEqualTo(2);
  }

  private static java.time.Instant clockStartPlus(Duration d) {
    return si.vending.statusmonitor.support.MutableClock.START.plus(d);
  }
}
