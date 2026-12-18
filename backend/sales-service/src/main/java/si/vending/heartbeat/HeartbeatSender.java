package si.vending.heartbeat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.Connection;
import java.sql.Statement;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import javax.sql.DataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Reports "I am alive" to the configured monitors. Own single daemon thread (not Spring
 * scheduling), so a slow monitor never delays other jobs. Cycles never overlap: one thread runs the
 * database check and then waits for all targets (each bounded by the request timeout).
 */
public class HeartbeatSender {

  private static final Logger LOG = LoggerFactory.getLogger(HeartbeatSender.class);
  private static final Duration DEFAULT_TIMEOUT = Duration.ofSeconds(10);
  private static final long MAX_RESPONSE_MS = 600_000;

  private record Target(String name, URI endpoint) {}

  private final String serviceName;
  private final String apiKey;
  private final int intervalSeconds;
  private final DataSource dataSource;
  private final Duration timeout;
  private final List<Target> targets;
  private final Map<String, Boolean> failing = new ConcurrentHashMap<>();
  private final HttpClient client;
  private boolean cycleBroken;
  private volatile boolean stopped;
  private ScheduledExecutorService scheduler;

  public HeartbeatSender(
      String serviceName, HeartbeatProperties properties, DataSource dataSource) {
    this(serviceName, properties, dataSource, DEFAULT_TIMEOUT);
  }

  HeartbeatSender(
      String serviceName, HeartbeatProperties properties, DataSource dataSource, Duration timeout) {
    this.serviceName = serviceName;
    this.apiKey = properties.apiKey().trim();
    this.intervalSeconds = properties.intervalSeconds();
    this.dataSource = dataSource;
    this.timeout = timeout;
    this.targets = resolveTargets(properties.url());
    this.client =
        targets.isEmpty()
            ? null
            : HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NEVER)
                .connectTimeout(timeout)
                .build();
  }

  private List<Target> resolveTargets(Map<String, String> urls) {
    Map<String, String> configured = new TreeMap<>();
    urls.forEach((name, url) -> {
      if (url != null && !url.isBlank()) configured.put(name, url.trim());
    });
    if (configured.isEmpty()) return List.of();
    if (apiKey.isEmpty()) {
      LOG.warn("Heartbeat sending is off: monitor URL is set but HEARTBEAT_API_KEY is empty");
      return List.of();
    }
    List<Target> result = new ArrayList<>();
    configured.forEach((name, url) -> {
      try {
        URI base = URI.create(url.replaceAll("/+$", ""));
        String scheme = base.getScheme();
        if (base.getHost() == null
            || scheme == null
            || !(scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))) {
          throw new IllegalArgumentException("not an http(s) URL");
        }
        if (scheme.equalsIgnoreCase("http") && !isLocal(base.getHost())) {
          LOG.warn("Heartbeat target '{}' skipped: a public monitor needs https", name);
          return;
        }
        result.add(new Target(name, URI.create(base + "/heartbeats")));
      } catch (IllegalArgumentException e) {
        LOG.warn("Heartbeat target '{}' skipped: invalid URL", name);
      }
    });
    return List.copyOf(result);
  }

  /** The key must not cross the internet in clear text; plain http is only for local monitors. */
  private static boolean isLocal(String host) {
    return host.equals("[::1]")
        || host.equals("host.docker.internal")
        || host.matches("127(\\.\\d{1,3}){3}")
        || !(host.contains(".") || host.contains(":"));
  }

  List<String> targetNames() {
    return targets.stream().map(Target::name).toList();
  }

  public boolean enabled() {
    return !targets.isEmpty();
  }

  public synchronized void start() {
    if (!enabled() || stopped || scheduler != null) return;
    scheduler =
        Executors.newSingleThreadScheduledExecutor(r -> {
          Thread t = new Thread(r, "heartbeat-sender");
          t.setDaemon(true);
          return t;
        });
    scheduler.scheduleWithFixedDelay(this::safeCycle, 0, intervalSeconds, TimeUnit.SECONDS);
    LOG.info("Heartbeat sender started for {} monitor(s)", targets.size());
  }

  public synchronized void stop() {
    stopped = true;
    if (scheduler != null) {
      scheduler.shutdownNow();
      scheduler = null;
    }
    if (client != null) client.shutdownNow();
  }

  /** Logs only the class name: the message of a rejected header would contain the key. */
  void safeCycle() {
    try {
      runCycle();
      cycleBroken = false;
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    } catch (Throwable t) {
      if (!cycleBroken && !stopped) {
        LOG.warn("Heartbeat cycle failed: {}", t.getClass().getSimpleName());
      }
      cycleBroken = true;
    }
  }

  void runCycle() throws InterruptedException {
    if (!enabled()) return;
    long started = System.nanoTime();
    boolean up = true;
    try (Connection c = dataSource.getConnection();
        Statement st = c.createStatement()) {
      st.setQueryTimeout(3);
      st.execute("SELECT 1");
    } catch (Exception e) {
      up = false;
    }
    long ms = Math.min(MAX_RESPONSE_MS, (System.nanoTime() - started) / 1_000_000);
    String body =
        "{\"imeStoritve\":\"%s\",\"status\":\"%s\",\"odzivniCasMs\":%d}"
            .formatted(serviceName, up ? "UP" : "DOWN", ms);

    List<CompletableFuture<Void>> pending = new ArrayList<>();
    for (Target target : targets) {
      HttpRequest request =
          HttpRequest.newBuilder(target.endpoint())
              .timeout(timeout)
              .header("Content-Type", "application/json")
              .header("X-Heartbeat-Key", apiKey)
              .POST(HttpRequest.BodyPublishers.ofString(body))
              .build();
      pending.add(
          client
              .sendAsync(request, HttpResponse.BodyHandlers.discarding())
              .handle((response, error) -> {
                if (error != null) {
                  Throwable cause = error.getCause() == null ? error : error.getCause();
                  record(target.name(), false, cause.getClass().getSimpleName());
                } else {
                  int code = response.statusCode();
                  record(target.name(), code / 100 == 2, "HTTP " + code);
                }
                return (Void) null;
              }));
    }
    try {
      CompletableFuture.allOf(pending.toArray(CompletableFuture[]::new))
          .get(timeout.toMillis() + 2000, TimeUnit.MILLISECONDS);
    } catch (java.util.concurrent.ExecutionException | java.util.concurrent.TimeoutException e) {
      pending.forEach(f -> f.cancel(true));
    }
  }

  private void record(String name, boolean ok, String detail) {
    if (stopped) return; // requests aborted by the shutdown are not monitor failures
    if (ok) {
      if (failing.remove(name) != null) {
        LOG.info("Heartbeat to '{}' recovered", name);
      }
    } else if (failing.put(name, Boolean.TRUE) == null) {
      LOG.warn("Heartbeat to '{}' failed: {}", name, detail);
    }
  }
}
