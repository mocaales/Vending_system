package si.vending.statusmonitor.heartbeat;

import java.time.Clock;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Deletes heartbeats older than HISTORY_DAYS: at startup and then at most once an hour. */
@Component
public class RetentionJob {

  private static final Logger LOG = LoggerFactory.getLogger(RetentionJob.class);

  private final HeartbeatRepository repository;
  private final HeartbeatProperties properties;
  private final Clock clock;

  public RetentionJob(HeartbeatRepository repository, HeartbeatProperties properties, Clock clock) {
    this.repository = repository;
    this.properties = properties;
    this.clock = clock;
  }

  /** Returns the number of deleted rows. */
  public int purge() {
    return repository.deleteBefore(
        clock.instant().minus(Duration.ofDays(properties.historyDays())));
  }

  @EventListener(ApplicationReadyEvent.class)
  public void onStartup() {
    safePurge();
  }

  @Scheduled(initialDelayString = "PT1H", fixedDelayString = "PT1H")
  public void hourly() {
    safePurge();
  }

  /** A sleeping database must never break the service; the next run retries. */
  private void safePurge() {
    try {
      int deleted = purge();
      if (deleted > 0) {
        LOG.info("Retention deleted {} old heartbeats", deleted);
      }
    } catch (RuntimeException e) {
      LOG.warn("Retention skipped: {}", e.getClass().getSimpleName());
    }
  }
}
