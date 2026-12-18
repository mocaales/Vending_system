package si.vending.statusmonitor.heartbeat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import si.vending.statusmonitor.core.ApiException;
import si.vending.statusmonitor.heartbeat.Dtos.HeartbeatOut;
import si.vending.statusmonitor.heartbeat.Dtos.HeartbeatPage;
import si.vending.statusmonitor.heartbeat.Dtos.StatusDetail;
import si.vending.statusmonitor.heartbeat.Dtos.StatusEntry;
import si.vending.statusmonitor.heartbeat.Dtos.StatusList;
import si.vending.statusmonitor.heartbeat.HeartbeatRepository.Row;

/** Business rules: the monitor stamps the time and the state is computed on read. */
@Service
public class HeartbeatService {

  private final HeartbeatRepository repository;
  private final HeartbeatProperties properties;
  private final Clock clock;

  public HeartbeatService(
      HeartbeatRepository repository, HeartbeatProperties properties, Clock clock) {
    this.repository = repository;
    this.properties = properties;
    this.clock = clock;
  }

  public HeartbeatOut record(String name, String status, int ms) {
    return toOut(repository.insert(name, status, ms, now()));
  }

  public StatusList list() {
    Instant now = now();
    Map<String, Row> latest =
        repository.latestPerService().stream()
            .collect(Collectors.toMap(Row::imeStoritve, Function.identity()));
    TreeSet<String> names = new TreeSet<>(properties.expectedServices());
    names.addAll(latest.keySet());
    List<StatusEntry> entries = new ArrayList<>();
    for (String name : names) {
      Row row = latest.get(name);
      entries.add(
          new StatusEntry(
              name,
              stateOf(row, now),
              row == null ? null : row.prejetOb(),
              row == null ? null : row.odzivniCasMs()));
    }
    return new StatusList(now, properties.downAfterSeconds(), entries);
  }

  public StatusDetail detail(String name) {
    Instant now = now();
    Row row = repository.latest(name).orElse(null);
    if (row == null) {
      requireExpected(name);
      return new StatusDetail(name, "DOWN", null, null, null, null, properties.downAfterSeconds());
    }
    long age = Math.max(0, Duration.between(row.prejetOb(), now).toSeconds());
    return new StatusDetail(
        name,
        stateOf(row, now),
        row.prejetOb(),
        row.odzivniCasMs(),
        row.status(),
        age,
        properties.downAfterSeconds());
  }

  public HeartbeatPage history(String name, int limit, int offset) {
    long total = repository.count(name);
    if (total == 0) {
      requireExpected(name);
    }
    List<HeartbeatOut> items =
        repository.history(name, limit, offset).stream().map(HeartbeatService::toOut).toList();
    return new HeartbeatPage(items, total, limit, offset);
  }

  /** The column keeps microseconds; the answer must equal what is stored. */
  private Instant now() {
    return clock.instant().truncatedTo(ChronoUnit.MICROS);
  }

  /** DOWN: never reported, last report is DOWN, or older than the threshold (strictly more). */
  private String stateOf(Row last, Instant now) {
    if (last == null || "DOWN".equals(last.status())) {
      return "DOWN";
    }
    Duration age = Duration.between(last.prejetOb(), now);
    return age.compareTo(Duration.ofSeconds(properties.downAfterSeconds())) > 0 ? "DOWN" : "UP";
  }

  private void requireExpected(String name) {
    if (!properties.expectedServices().contains(name)) {
      throw new ApiException(
          HttpStatus.NOT_FOUND, "SERVICE_NOT_FOUND", "No service with this name is known.");
    }
  }

  private static HeartbeatOut toOut(Row row) {
    return new HeartbeatOut(
        row.id(), row.imeStoritve(), row.status(), row.odzivniCasMs(), row.prejetOb());
  }
}
