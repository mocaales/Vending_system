package si.vending.sales.sales;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import si.vending.sales.core.ApiException;
import si.vending.sales.core.Page;
import si.vending.sales.sales.SaleDtos.DailyStatsOut;
import si.vending.sales.sales.SaleDtos.DayTotals;
import si.vending.sales.sales.SaleDtos.ReconciliationIn;
import si.vending.sales.sales.SaleDtos.ReconciliationState;
import si.vending.sales.sales.SaleDtos.SaleOut;
import si.vending.sales.sales.SaleDtos.SalesStatsOut;
import si.vending.sales.sales.SaleQueryRepository.Filter;

/** Reads of stored sales (list, one sale, statistics). Never calls Product or Inventory. */
@Service
public class SaleQueryService {

  private static final Logger LOG = LoggerFactory.getLogger(SaleQueryService.class);

  private final SaleQueryRepository queries;
  private final SaleRepository sales;

  public SaleQueryService(SaleQueryRepository queries, SaleRepository sales) {
    this.queries = queries;
    this.sales = sales;
  }

  @Transactional(readOnly = true)
  public Page<SaleOut> list(
      UUID machineId,
      UUID productId,
      Instant from,
      Instant to,
      ReconciliationState reconciliation,
      int limit,
      int offset) {
    Filter filter = filter(machineId, productId, from, to, reconciliation);
    long total = queries.count(filter);
    List<SaleOut> items = queries.page(filter, limit, offset).stream().map(SaleOut::of).toList();
    return new Page<>(items, total, limit, offset);
  }

  @Transactional(readOnly = true)
  public SaleOut get(UUID saleId) {
    return sales.findById(saleId).map(SaleOut::of).orElseThrow(SaleQueryService::notFound);
  }

  /**
   * NEEDS_RECONCILIATION to RESOLVED. The conditional UPDATE decides the winner of concurrent
   * requests; the others then see the committed row: the same body is 200, anything else 409.
   */
  @Transactional
  public SaleOut resolve(UUID saleId, ReconciliationIn in, UUID operatorId) {
    int updated =
        sales.resolve(
            saleId,
            in.resolution().name(),
            in.note(),
            Instant.now().truncatedTo(ChronoUnit.MICROS),
            operatorId);
    Sale sale = sales.findById(saleId).orElseThrow(() -> notFound());
    if (updated == 1) {
      LOG.info(
          "Sale {} reconciliation resolved as {} by operator {}",
          saleId,
          in.resolution(),
          operatorId);
    }
    if (updated == 1 || (sale.resolution() == in.resolution() && in.note().equals(sale.note()))) {
      return SaleOut.of(sale);
    }
    throw new ApiException(
        HttpStatus.CONFLICT,
        "INVALID_STATE_TRANSITION",
        "The sale is not waiting for reconciliation, or it was resolved differently.");
  }

  private static ApiException notFound() {
    return new ApiException(HttpStatus.NOT_FOUND, "SALE_NOT_FOUND", "Sale not found.");
  }

  /** Statistics of all machines, or of one when {@code machineId} is given. */
  @Transactional(readOnly = true)
  public SalesStatsOut stats(UUID machineId, Instant from, Instant to, int top) {
    Filter filter = filter(machineId, null, from, to, null);
    return new SalesStatsOut(queries.totals(filter), queries.topProducts(filter, top));
  }

  /** Inclusive UTC date window of the daily statistics and the export; at most 92 days. */
  public record DayWindow(java.time.LocalDate from, java.time.LocalDate to) {
    Instant start() {
      return from.atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
    }

    Instant endExclusive() {
      return to.plusDays(1).atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
    }
  }

  static final int MAX_WINDOW_DAYS = 92;
  static final String DEFAULT_CURRENCY = "EUR";

  public static DayWindow window(java.time.LocalDate from, java.time.LocalDate to) {
    if (from == null) {
      throw ApiException.invalidField("from", "is required.");
    }
    if (to == null) {
      throw ApiException.invalidField("to", "is required.");
    }
    checkBound("from", from.atStartOfDay(java.time.ZoneOffset.UTC).toInstant());
    checkBound("to", to.atStartOfDay(java.time.ZoneOffset.UTC).toInstant());
    if (from.isAfter(to)) {
      throw ApiException.invalidField("from", "must not be after to.");
    }
    if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_WINDOW_DAYS) {
      throw ApiException.invalidField("to", "the window is at most " + MAX_WINDOW_DAYS + " days.");
    }
    return new DayWindow(from, to);
  }

  /**
   * Every date of the window with each currency seen in it (EUR when there are no sales); days
   * without sales carry zeros.
   */
  @Transactional(readOnly = true)
  public DailyStatsOut daily(UUID machineId, DayWindow w) {
    Filter filter = new Filter(machineId, null, w.start(), w.endExclusive(), null);
    List<DayTotals> found = queries.dailyTotals(filter);
    java.util.SortedSet<String> currencies = new java.util.TreeSet<>();
    found.forEach(t -> currencies.add(t.currency()));
    if (currencies.isEmpty()) {
      currencies.add(DEFAULT_CURRENCY);
    }
    Map<String, DayTotals> byKey = new HashMap<>();
    found.forEach(t -> byKey.put(t.date() + "|" + t.currency(), t));
    List<DayTotals> days = new ArrayList<>();
    for (java.time.LocalDate d = w.from(); !d.isAfter(w.to()); d = d.plusDays(1)) {
      for (String currency : currencies) {
        DayTotals t = byKey.get(d + "|" + currency);
        days.add(t != null ? t : new DayTotals(d, currency, 0, 0, "0.00"));
      }
    }
    return new DailyStatsOut(days, queries.dailyProducts(filter));
  }

  /** One export page; see {@link SaleQueryRepository#exportPage}. */
  public List<SaleQueryRepository.ExportRow> exportPage(
      UUID machineId, DayWindow w, java.time.OffsetDateTime afterAt, UUID afterId, int size) {
    Filter filter = new Filter(machineId, null, w.start(), w.endExclusive(), null);
    return queries.exportPage(filter, afterAt, afterId, size);
  }

  private static Filter filter(
      UUID machineId,
      UUID productId,
      Instant from,
      Instant to,
      ReconciliationState reconciliation) {
    checkBound("from", from);
    checkBound("to", to);
    if (from != null && to != null && from.isAfter(to)) {
      throw ApiException.invalidField("from", "must not be after to.");
    }
    return new Filter(machineId, productId, from, to, reconciliation);
  }

  private static void checkBound(String field, Instant value) {
    if (value != null
        && (value.isBefore(SaleDtos.OCCURRED_AT_MIN) || value.isAfter(SaleDtos.TIME_MAX))) {
      throw ApiException.invalidField(
          field, "must be between " + SaleDtos.OCCURRED_AT_MIN + " and " + SaleDtos.TIME_MAX + ".");
    }
  }
}
