package si.vending.statusmonitor.heartbeat;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class HeartbeatRepository {

  /** One stored heartbeat. */
  public record Row(
      long id, String imeStoritve, String status, int odzivniCasMs, Instant prejetOb) {}

  private static Row map(ResultSet rs, int rowNum) throws SQLException {
    return new Row(
        rs.getLong("id"),
        rs.getString("ime_storitve"),
        rs.getString("status"),
        rs.getInt("odzivni_cas_ms"),
        rs.getObject("prejet_ob", OffsetDateTime.class).toInstant());
  }

  private static final String COLUMNS = "id, ime_storitve, status, odzivni_cas_ms, prejet_ob";

  private final JdbcClient jdbc;

  public HeartbeatRepository(JdbcClient jdbc) {
    this.jdbc = jdbc;
  }

  public Row insert(String name, String status, int ms, Instant receivedAt) {
    return jdbc.sql(
            "INSERT INTO heartbeat (ime_storitve, status, odzivni_cas_ms, prejet_ob) "
                + "VALUES (:name, :status, :ms, :at) RETURNING "
                + COLUMNS)
        .param("name", name)
        .param("status", status)
        .param("ms", ms)
        .param("at", OffsetDateTime.ofInstant(receivedAt, ZoneOffset.UTC))
        .query(HeartbeatRepository::map)
        .single();
  }

  /** The newest heartbeat of every service that ever reported: one query for all of them. */
  public List<Row> latestPerService() {
    return jdbc.sql(
            "SELECT DISTINCT ON (ime_storitve) "
                + COLUMNS
                + " FROM heartbeat ORDER BY ime_storitve, prejet_ob DESC, id DESC")
        .query(HeartbeatRepository::map)
        .list();
  }

  public Optional<Row> latest(String name) {
    return jdbc.sql(
            "SELECT "
                + COLUMNS
                + " FROM heartbeat WHERE ime_storitve = :name "
                + "ORDER BY prejet_ob DESC, id DESC LIMIT 1")
        .param("name", name)
        .query(HeartbeatRepository::map)
        .optional();
  }

  public long count(String name) {
    return jdbc.sql("SELECT count(*) FROM heartbeat WHERE ime_storitve = :name")
        .param("name", name)
        .query(Long.class)
        .single();
  }

  public List<Row> history(String name, int limit, int offset) {
    return jdbc.sql(
            "SELECT "
                + COLUMNS
                + " FROM heartbeat WHERE ime_storitve = :name "
                + "ORDER BY prejet_ob DESC, id DESC LIMIT :limit OFFSET :offset")
        .param("name", name)
        .param("limit", limit)
        .param("offset", offset)
        .query(HeartbeatRepository::map)
        .list();
  }

  /** Deletes records received strictly before the cutoff; returns how many. */
  public int deleteBefore(Instant cutoff) {
    return jdbc.sql("DELETE FROM heartbeat WHERE prejet_ob < :cutoff")
        .param("cutoff", OffsetDateTime.ofInstant(cutoff, ZoneOffset.UTC))
        .update();
  }
}
