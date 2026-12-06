package si.vending.monitoring.alarm;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import si.vending.monitoring.core.TraceIdFilter;
import si.vending.monitoring.notification.NotificationOutbox;

/**
 * Escalation of alarms nobody acknowledged: an ACTIVE, unacknowledged alarm older than the
 * machine's {@code escalation_minutes} gets {@code escalated_at} and one ESCALATION outbox row in
 * the same transaction. Each alarm is escalated once; a pass handles at most {@link #BATCH} alarms.
 * Scheduling is switched on by {@link JobsConfig}; {@link #escalateDue()} can be called directly.
 */
@Component
public class EscalationJob {

  private static final Logger LOG = LoggerFactory.getLogger(EscalationJob.class);
  static final int BATCH = 50;

  private final JdbcClient jdbc;
  private final NotificationOutbox outbox;
  private final TransactionTemplate transaction;
  private final Clock clock;

  public EscalationJob(
      JdbcClient jdbc, NotificationOutbox outbox, TransactionTemplate transaction, Clock clock) {
    this.jdbc = jdbc;
    this.outbox = outbox;
    this.transaction = transaction;
    this.clock = clock;
  }

  @Scheduled(
      fixedDelayString = "${monitoring.escalation.interval:PT30S}",
      initialDelayString = "${monitoring.escalation.initial-delay:PT30S}")
  public void run() {
    MDC.put(TraceIdFilter.MDC_KEY, UUID.randomUUID().toString());
    try {
      escalateDue();
    } catch (RuntimeException e) {
      LOG.warn("Escalation pass failed: error={}", e.getClass().getSimpleName());
    } finally {
      MDC.remove(TraceIdFilter.MDC_KEY);
    }
  }

  /** One pass in one transaction. Returns the number of alarms escalated. */
  public int escalateDue() {
    Instant now = clock.instant().truncatedTo(ChronoUnit.MICROS);
    Integer escalated =
        transaction.execute(status -> {
          List<UUID> ids =
              jdbc.sql(
                      """
                      UPDATE alert SET escalated_at = :now WHERE id IN (
                          SELECT a.id FROM alert a JOIN threshold t ON t.machine_id = a.machine_id
                          WHERE a.status = 'ACTIVE' AND a.acknowledged_at IS NULL
                            AND a.escalated_at IS NULL AND t.escalation_minutes IS NOT NULL
                            AND a.opened_at <= CAST(:now AS timestamptz) - make_interval(mins => t.escalation_minutes)
                          ORDER BY a.opened_at, a.id LIMIT :batch
                          FOR UPDATE OF a SKIP LOCKED)
                      RETURNING id
                      """)
                  .param("now", Timestamp.from(now))
                  .param("batch", BATCH)
                  .query(UUID.class)
                  .list();
          ids.forEach(id -> outbox.enqueueEscalation(id, now));
          return ids.size();
        });
    int count = escalated == null ? 0 : escalated;
    if (count > 0) {
      LOG.info("Escalated {} unacknowledged alarms", count);
    }
    return count;
  }
}
