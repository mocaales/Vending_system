package si.vending.statusmonitor.heartbeat;

import java.time.Instant;
import java.util.List;

/** Response models; field names are Slovenian as the course assignment requires. */
public final class Dtos {

  private Dtos() {}

  public record HeartbeatOut(
      long id, String imeStoritve, String status, int odzivniCasMs, Instant prejetOb) {}

  public record HeartbeatPage(List<HeartbeatOut> items, long total, int limit, int offset) {}

  public record StatusEntry(
      String imeStoritve, String status, Instant zadnjiHeartbeat, Integer odzivniCasMs) {}

  public record StatusList(Instant cas, int pragSekund, List<StatusEntry> storitve) {}

  public record StatusDetail(
      String imeStoritve,
      String status,
      Instant zadnjiHeartbeat,
      Integer odzivniCasMs,
      String zadnjiJavljeniStatus,
      Long starostSekund,
      int pragSekund) {}
}
