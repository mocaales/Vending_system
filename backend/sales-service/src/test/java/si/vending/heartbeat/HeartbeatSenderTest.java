package si.vending.heartbeat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import javax.sql.DataSource;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;

class HeartbeatSenderTest {

  private static final String KEY = "super-secret-key-123";

  record Hit(String path, String key, String body) {}

  private final List<HttpServer> servers = new CopyOnWriteArrayList<>();
  private final List<HeartbeatSender> senders = new CopyOnWriteArrayList<>();
  private final ListAppender<ILoggingEvent> logs = new ListAppender<>();
  private final Logger logger = (Logger) org.slf4j.LoggerFactory.getLogger(HeartbeatSender.class);

  @BeforeEach
  void attach() {
    logs.start();
    logger.addAppender(logs);
  }

  @AfterEach
  void cleanup() {
    logger.detachAppender(logs);
    senders.forEach(HeartbeatSender::stop);
    servers.forEach(s -> s.stop(0));
  }

  private String monitor(int status, List<Hit> hits) throws IOException {
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/",
        ex -> {
          hits.add(
              new Hit(
                  ex.getRequestMethod() + " " + ex.getRequestURI().getPath(),
                  ex.getRequestHeaders().getFirst("X-Heartbeat-Key"),
                  new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));
          ex.sendResponseHeaders(status, -1);
          ex.close();
        });
    server.start();
    servers.add(server);
    return "http://127.0.0.1:" + server.getAddress().getPort();
  }

  private String hangingMonitor(CountDownLatch release) throws IOException {
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/",
        ex -> {
          try {
            release.await(30, TimeUnit.SECONDS);
          } catch (InterruptedException ignored) {
          }
          ex.close();
        });
    server.start();
    servers.add(server);
    return "http://127.0.0.1:" + server.getAddress().getPort();
  }

  private static DataSource db(boolean up) throws SQLException {
    DataSource ds = mock(DataSource.class);
    if (!up) {
      when(ds.getConnection()).thenThrow(new SQLException("db down"));
      return ds;
    }
    Connection c = mock(Connection.class);
    Statement st = mock(Statement.class);
    when(ds.getConnection()).thenReturn(c);
    when(c.createStatement()).thenReturn(st);
    when(st.execute(anyString())).thenReturn(true);
    return ds;
  }

  private HeartbeatSender sender(
      DataSource ds, Map<String, String> urls, String key, int timeoutMs) {
    HeartbeatSender s =
        new HeartbeatSender(
            "sales-service",
            new HeartbeatProperties(urls, key, 30),
            ds,
            Duration.ofMillis(timeoutMs));
    senders.add(s);
    return s;
  }

  @Test
  void everyConfiguredMonitorGetsTheBodyAndKeyAndBlankOnesNothing() throws Exception {
    List<Hit> a = new CopyOnWriteArrayList<>();
    List<Hit> b = new CopyOnWriteArrayList<>();
    String ua = monitor(201, a);
    String ub = monitor(201, b) + "/"; // trailing slash tolerated
    HeartbeatSender s = sender(db(true), Map.of("ales", ua, "nejc", ub, "darko", " "), KEY, 2000);

    s.runCycle();

    assertThat(a).hasSize(1);
    assertThat(b).hasSize(1);
    assertThat(a.get(0).path()).isEqualTo("POST /heartbeats");
    assertThat(b.get(0).path()).isEqualTo("POST /heartbeats");
    assertThat(a.get(0).key()).isEqualTo(KEY);
    assertThat(a.get(0).body())
        .matches("\\{\"imeStoritve\":\"sales-service\",\"status\":\"UP\",\"odzivniCasMs\":\\d+\\}");
  }

  @Test
  void aFailingOrDeadMonitorDoesNotStopTheOthers() throws Exception {
    List<Hit> ok = new CopyOnWriteArrayList<>();
    List<Hit> bad = new CopyOnWriteArrayList<>();
    CountDownLatch release = new CountDownLatch(1);
    HeartbeatSender s =
        sender(
            db(true),
            Map.of(
                "ales", monitor(201, ok),
                "nejc", monitor(500, bad),
                "darko", hangingMonitor(release)),
            KEY,
            700);

    long t0 = System.nanoTime();
    s.runCycle();
    release.countDown();

    assertThat(ok).hasSize(1);
    assertThat(bad).hasSize(1);
    assertThat(Duration.ofNanos(System.nanoTime() - t0)).isLessThan(Duration.ofSeconds(5));
  }

  @Test
  void unreachableOwnDatabaseIsReportedAsDown() throws Exception {
    List<Hit> hits = new CopyOnWriteArrayList<>();
    HeartbeatSender s = sender(db(false), Map.of("ales", monitor(201, hits)), KEY, 2000);

    s.runCycle();

    assertThat(hits).hasSize(1);
    assertThat(hits.get(0).body()).contains("\"status\":\"DOWN\"");
  }

  @Test
  void repeatedFailureLogsOneWarnAndRecoveryOneInfoNeverTheKey() throws Exception {
    AtomicInteger status = new AtomicInteger(500);
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext(
        "/",
        ex -> {
          ex.getRequestBody().readAllBytes();
          ex.sendResponseHeaders(status.get(), -1);
          ex.close();
        });
    server.start();
    servers.add(server);
    HeartbeatSender s =
        sender(
            db(true),
            Map.of("ales", "http://127.0.0.1:" + server.getAddress().getPort()),
            KEY,
            2000);

    s.runCycle();
    s.runCycle();
    s.runCycle();
    status.set(201);
    s.runCycle();
    s.runCycle();

    assertThat(logs.list.stream().filter(e -> e.getLevel() == Level.WARN)).hasSize(1);
    assertThat(logs.list.stream().filter(e -> e.getLevel() == Level.INFO)).hasSize(1);
    assertThat(logs.list.stream().map(ILoggingEvent::getFormattedMessage))
        .noneMatch(m -> m.contains(KEY));
  }

  @Test
  void redirectsAreNotFollowedSoTheKeyCannotLeak() throws Exception {
    List<Hit> other = new CopyOnWriteArrayList<>();
    String target = monitor(201, other);
    HttpServer redirector = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    redirector.createContext(
        "/",
        ex -> {
          ex.getResponseHeaders().add("Location", target + "/heartbeats");
          ex.sendResponseHeaders(307, -1);
          ex.close();
        });
    redirector.start();
    servers.add(redirector);
    HeartbeatSender s =
        sender(
            db(true),
            Map.of("ales", "http://127.0.0.1:" + redirector.getAddress().getPort()),
            KEY,
            2000);

    s.runCycle();

    assertThat(other).isEmpty();
  }

  @Test
  void disabledWithoutUrlsAndWithoutKeyAndInvalidUrlOnlySkipsThatTarget() throws Exception {
    assertThat(sender(db(true), Map.of("ales", "", "nejc", " "), KEY, 500).enabled()).isFalse();
    assertThat(sender(db(true), Map.of(), "", 500).enabled()).isFalse();

    logs.list.clear();
    assertThat(sender(db(true), Map.of("ales", "http://127.0.0.1:1"), " ", 500).enabled())
        .isFalse();
    assertThat(logs.list.stream().filter(e -> e.getLevel() == Level.WARN)).hasSize(1);

    List<Hit> hits = new CopyOnWriteArrayList<>();
    logs.list.clear();
    HeartbeatSender s =
        sender(db(true), Map.of("ales", "not a url", "nejc", monitor(201, hits)), KEY, 500);
    assertThat(s.enabled()).isTrue();
    s.runCycle();
    assertThat(hits).hasSize(1);
    assertThat(logs.list.stream().filter(e -> e.getLevel() == Level.WARN)).hasSize(1);
  }

  @Test
  void startSendsAtOnceOnItsOwnDaemonThreadAndStopReturnsPromptlyDuringASlowMonitor()
      throws Exception {
    List<Hit> hits = new CopyOnWriteArrayList<>();
    HeartbeatSender fast = sender(db(true), Map.of("ales", monitor(201, hits)), KEY, 2000);
    fast.start();
    long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
    while (hits.isEmpty() && System.nanoTime() < deadline) Thread.sleep(20);
    assertThat(hits).isNotEmpty();
    assertThat(
            Thread.getAllStackTraces().keySet().stream()
                .filter(t -> t.getName().equals("heartbeat-sender"))
                .allMatch(Thread::isDaemon))
        .isTrue();
    fast.stop();

    CountDownLatch release = new CountDownLatch(1);
    HeartbeatSender slow = sender(db(true), Map.of("ales", hangingMonitor(release)), KEY, 10_000);
    slow.start();
    Thread.sleep(300);
    long t0 = System.nanoTime();
    slow.stop();
    release.countDown();
    assertThat(Duration.ofNanos(System.nanoTime() - t0)).isLessThan(Duration.ofSeconds(2));
  }

  @Test
  void realEnvironmentVariableNamesBindToTheProperties() {
    var env = new StandardEnvironment();
    env.getPropertySources()
        .replace(
            StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
            new SystemEnvironmentPropertySource(
                StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                Map.of(
                    "HEARTBEAT_URL_ALES", "https://a.example",
                    "HEARTBEAT_URL_NEJC", "https://n.example",
                    "HEARTBEAT_URL_DARKO", "",
                    "HEARTBEAT_API_KEY", "k",
                    "HEARTBEAT_INTERVAL_SECONDS", "7")));
    ConfigurationPropertySources.attach(env);

    HeartbeatProperties p = Binder.get(env).bind("heartbeat", HeartbeatProperties.class).get();

    assertThat(p.url())
        .containsEntry("ales", "https://a.example")
        .containsEntry("nejc", "https://n.example");
    assertThat(p.apiKey()).isEqualTo("k");
    assertThat(p.intervalSeconds()).isEqualTo(7);
  }

  @Test
  void defaultsAreDisabledAndThirtySeconds() {
    HeartbeatProperties p = new HeartbeatProperties(null, null, null);
    assertThat(p.url()).isEmpty();
    assertThat(p.apiKey()).isEmpty();
    assertThat(p.intervalSeconds()).isEqualTo(30);
  }

  @Test
  void plainHttpIsOnlyAllowedForLocalAndSingleLabelHostsHttpsForAll() throws Exception {
    Map<String, String> urls =
        Map.of(
            "public", "http://status.onrender.com",
            "creds", "http://user:pw@status.onrender.com",
            "single", "http://status-monitor-ales:8000",
            "loop", "http://127.0.0.1:9",
            "local", "http://localhost:9",
            "v6", "http://[::1]:9",
            "docker", "http://host.docker.internal:9",
            "secure", "https://status.onrender.com");
    logs.list.clear();
    HeartbeatSender s = sender(db(true), urls, KEY, 500);
    assertThat(s.targetNames())
        .containsExactlyInAnyOrder("single", "loop", "local", "v6", "docker", "secure");
    var warns =
        logs.list.stream()
            .filter(e -> e.getLevel() == Level.WARN)
            .map(e -> e.getFormattedMessage());
    assertThat(warns)
        .hasSize(2)
        .allMatch(m -> m.contains("https") && !m.contains("pw") && !m.contains("onrender"));
  }

  @Test
  void aBrokenCycleIsWarnedOnceWithClassNameOnly() throws Exception {
    HeartbeatSender s = sender(db(true), Map.of("ales", "http://127.0.0.1:9"), "bad\nkey", 500);
    logs.list.clear();
    s.safeCycle();
    s.safeCycle();
    s.safeCycle();
    var warns = logs.list.stream().filter(e -> e.getLevel() == Level.WARN).toList();
    assertThat(warns).hasSize(1);
    assertThat(warns.get(0).getFormattedMessage())
        .contains("IllegalArgumentException")
        .doesNotContain("bad");
  }

  @Test
  void stoppingDuringARequestLogsNoFailureWarning() throws Exception {
    CountDownLatch release = new CountDownLatch(1);
    HeartbeatSender s = sender(db(true), Map.of("ales", hangingMonitor(release)), KEY, 10_000);
    s.start();
    Thread.sleep(300);
    logs.list.clear();
    s.stop();
    Thread.sleep(500);
    release.countDown();
    assertThat(logs.list.stream().filter(e -> e.getLevel() == Level.WARN)).isEmpty();
  }

  @Test
  void anUnreachableMonitorIsLoggedWithTheRealCause() throws Exception {
    HeartbeatSender s = sender(db(true), Map.of("ales", "http://127.0.0.1:1"), KEY, 2000);
    logs.list.clear();
    s.runCycle();
    assertThat(logs.list).hasSize(1);
    assertThat(logs.list.get(0).getFormattedMessage()).contains("ConnectException");
  }
}
