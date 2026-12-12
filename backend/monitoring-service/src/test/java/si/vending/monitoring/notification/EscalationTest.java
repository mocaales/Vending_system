package si.vending.monitoring.notification;

import static org.assertj.core.api.Assertions.assertThat;

import ch.qos.logback.classic.spi.ILoggingEvent;
import com.icegreen.greenmail.util.GreenMail;
import com.icegreen.greenmail.util.ServerSetup;
import jakarta.mail.Address;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.net.ServerSocket;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import si.vending.monitoring.alarm.EscalationJob;
import si.vending.monitoring.alert.support.AlertApiTest;
import si.vending.monitoring.core.support.LogCapture;

/**
 * #147: an unacknowledged alarm older than the machine's {@code escalationMinutes} gets exactly one
 * extra e-mail through the outbox. The job and the worker are called directly with a clock the test
 * moves; the scheduler is off in tests.
 */
class EscalationTest extends AlertApiTest {

  static class MutableClock extends java.time.Clock {
    private volatile Instant now = Instant.now();

    void set(Instant instant) {
      now = instant;
    }

    @Override
    public java.time.ZoneId getZone() {
      return ZoneOffset.UTC;
    }

    @Override
    public java.time.Clock withZone(java.time.ZoneId zone) {
      return this;
    }

    @Override
    public Instant instant() {
      return now;
    }
  }

  @TestConfiguration
  static class ClockConfig {
    @Bean
    @Primary
    MutableClock testClock() {
      return new MutableClock();
    }
  }

  private static final int SMTP_PORT = freePort();
  private static final GreenMail SMTP =
      new GreenMail(new ServerSetup(SMTP_PORT, "127.0.0.1", ServerSetup.PROTOCOL_SMTP));

  static {
    SMTP.start();
  }

  @DynamicPropertySource
  static void mail(DynamicPropertyRegistry registry) {
    registry.add("spring.mail.host", () -> "127.0.0.1");
    registry.add("spring.mail.port", () -> SMTP_PORT);
    registry.add("notification.mail.from", () -> "alarmi@vending.test");
    registry.add("notification.mail.to", () -> "ops@vending.test");
    registry.add("notification.mail.escalation-to", () -> "boss@vending.test");
    registry.add("notification.max-attempts", () -> 3);
  }

  @Autowired EscalationJob job;
  @Autowired NotificationWorker worker;
  @Autowired MutableClock clock;

  private String machine;
  private Instant now;

  @BeforeEach
  void setUp() {
    if (SMTP.getSmtp() == null || !SMTP.getSmtp().isRunning()) {
      SMTP.start();
    }
    SMTP.reset();
    jdbc.update("DELETE FROM notification");
    jdbc.update("UPDATE threshold SET escalation_minutes = NULL");
    now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
    clock.set(now);
    machine = newMachine();
  }

  @AfterAll
  static void stop() {
    SMTP.stop();
  }

  private void escalateAfter(String minutes) {
    String body =
        "{\"maxTempC\":\"8.0\",\"resetTempC\":\"7.0\",\"consecutiveReadings\":2,"
            + "\"doorOpenMaxSeconds\":120,\"noDataMaxSeconds\":300,\"escalationMinutes\":"
            + minutes
            + "}";
    assertThat(put("/v1/thresholds/" + machine, body, operator()).status()).isEqualTo(200);
  }

  private String alertOpenedMinutesAgo(long minutes) {
    return seedAlert(
        machine,
        "TEMPERATURE_HIGH",
        "ACTIVE",
        now.minus(Duration.ofMinutes(minutes)),
        null,
        null,
        null,
        null,
        null);
  }

  private long rows(String kind) {
    return jdbc.queryForObject(
        "SELECT count(*) FROM notification n JOIN alert a ON a.id = n.alert_id"
            + " WHERE a.machine_id = ?::uuid AND n.kind = ?",
        Long.class,
        machine,
        kind);
  }

  private Map<String, Object> escalationRow() {
    return jdbc.queryForMap(
        "SELECT n.status, n.attempts FROM notification n JOIN alert a ON a.id = n.alert_id"
            + " WHERE a.machine_id = ?::uuid AND n.kind = 'ESCALATION'",
        machine);
  }

  @Test
  void oldUnacknowledgedAlertIsEscalatedExactlyOnceAndMailedToTheEscalationRecipients()
      throws Exception {
    escalateAfter("30");
    String id = alertOpenedMinutesAgo(40);

    assertThat(job.escalateDue()).isEqualTo(1);
    assertThat(job.escalateDue()).isZero();

    assertThat(rows("ESCALATION")).isEqualTo(1);
    assertThat(find(machine, id).get("escalatedAt")).isNotNull();

    worker.processDue();
    worker.processDue();

    MimeMessage[] received = SMTP.getReceivedMessages();
    assertThat(received).hasSize(1);
    assertThat(received[0].getSubject())
        .startsWith("[Vending] ESKALACIJA:")
        .contains("TEMPERATURE_HIGH");
    assertThat(received[0].getAllRecipients())
        .extracting(Address::toString)
        .containsExactly("boss@vending.test");
    assertThat(received[0].getContent().toString()).contains("Alarm ni potrjen");
    assertThat(escalationRow()).containsEntry("status", "SENT");
    // the alarm's own notification state belongs to its OPEN row, not to the escalation row
    assertThat(
            jdbc.queryForMap(
                "SELECT notification_status, notification_attempts FROM alert WHERE id = ?::uuid",
                id))
        .containsEntry("notification_status", "PENDING")
        .containsEntry("notification_attempts", 0);
  }

  @Test
  void acknowledgedResolvedYoungOrDisabledAlertsAreNotEscalated() {
    escalateAfter("30");
    String acked = alertOpenedMinutesAgo(40);
    assertThat(acknowledge(acked).status()).isEqualTo(200);
    seedAlert(
        machine,
        "DOOR_OPEN",
        "RESOLVED",
        now.minus(Duration.ofMinutes(50)),
        null,
        null,
        now.minus(Duration.ofMinutes(5)),
        null,
        "AUTO");
    seedAlert(
        machine,
        "OFFLINE",
        "ACTIVE",
        now.minus(Duration.ofMinutes(10)),
        null,
        null,
        null,
        null,
        null);

    assertThat(job.escalateDue()).isZero();
    assertThat(rows("ESCALATION")).isZero();

    // switched off: an old alarm stays as it is
    String other = newMachine();
    seedAlert(
        other,
        "OFFLINE",
        "ACTIVE",
        now.minus(Duration.ofMinutes(500)),
        null,
        null,
        null,
        null,
        null);
    assertThat(job.escalateDue()).isZero();
  }

  @Test
  void jobLogWithoutARequestHasAFreshCorrelationAndClearsIt() {
    escalateAfter("30");
    String id = alertOpenedMinutesAgo(40);
    try (LogCapture log = new LogCapture()) {
      job.run();

      java.util.List<ILoggingEvent> mine = log.from("EscalationJob");
      assertThat(mine).anyMatch(e -> e.getFormattedMessage().contains(id));
      for (ILoggingEvent e : mine) {
        String correlation = e.getMDCPropertyMap().get("traceId");
        assertThat(java.util.UUID.fromString(correlation)).isNotNull();
        assertThat(LogCapture.line(e)).contains(" - Correlation: " + correlation + " [");
      }
      assertThat(org.slf4j.MDC.get("traceId")).isNull();
    }
  }

  @Test
  void theAlarmIsEscalatedOnceTheClockPassesTheLimit() {
    escalateAfter("30");
    alertOpenedMinutesAgo(10);
    assertThat(job.escalateDue()).isZero();

    clock.set(now.plus(Duration.ofMinutes(21)));

    assertThat(job.escalateDue()).isEqualTo(1);
  }

  @Test
  void smtpOutageKeepsTheEscalationPendingAndItIsSentOnceAfterRecovery() {
    escalateAfter("30");
    String id = alertOpenedMinutesAgo(40);
    job.escalateDue();
    SMTP.stop();

    worker.processDue();
    assertThat(escalationRow()).containsEntry("status", "PENDING").containsEntry("attempts", 1);
    assertThat(worker.processDue()).isZero(); // backing off

    SMTP.start();
    clock.set(now.plus(Duration.ofHours(1)));
    assertThat(worker.processDue()).isEqualTo(1);

    assertThat(SMTP.getReceivedMessages()).hasSize(1);
    assertThat(escalationRow()).containsEntry("status", "SENT").containsEntry("attempts", 2);
    assertThat(
            jdbc.queryForObject(
                "SELECT notification_attempts FROM alert WHERE id = ?::uuid", Integer.class, id))
        .isZero();
  }

  @Test
  void escalationFallsBackToTheNormalRecipientsWhenNoEscalationRecipientIsSet() {
    NotificationWorker w =
        new NotificationWorker(
            null,
            null,
            null,
            null,
            null,
            "from@x",
            "ops@x, other@x",
            "",
            8,
            Duration.ofSeconds(30));

    assertThat(w.recipientsFor("ESCALATION")).containsExactly("ops@x", "other@x");
    assertThat(w.recipientsFor("OPEN")).containsExactly("ops@x", "other@x");
  }

  private static int freePort() {
    try (ServerSocket socket = new ServerSocket(0)) {
      return socket.getLocalPort();
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }
}
