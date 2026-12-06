package si.vending.sales.sales;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import si.vending.sales.core.support.Http;
import si.vending.sales.sales.support.SalesReadTest;

/**
 * GET /v1/sales/stats/daily and GET /v1/sales/export (issue #148). Dates are UTC, both inclusive,
 * at most 92 days. Every fixture uses its own machine id, which the routes accept as a filter.
 */
class SalesDailyExportTest extends SalesReadTest {

  private static final String HEADER =
      "saleId,occurredAt,machineId,slotId,productId,quantity,unitPricePaid,currency,"
          + "paymentMethod,inventoryState";

  @SuppressWarnings("unchecked")
  private static List<Map<String, Object>> list(Http.Response response, String key) {
    assertThat(response.status()).as(response.body()).isEqualTo(200);
    return (List<Map<String, Object>>) response.json().get(key);
  }

  @Test
  void dailyShowsEveryDateWithZerosForQuietDays() {
    UUID machine = UUID.randomUUID();
    UUID milk = UUID.randomUUID();
    UUID eggs = UUID.randomUUID();
    insert(machine, milk, 2, "2.50", "EUR", Instant.parse("2071-03-01T23:59:59Z"), "APPLIED", null);
    insert(machine, eggs, 1, "0.10", "EUR", Instant.parse("2071-03-01T00:00:00Z"), "APPLIED", null);
    insert(machine, milk, 1, "2.50", "EUR", Instant.parse("2071-03-03T12:00:00Z"), "PENDING", null);
    insert(machine, milk, 3, "1.00", "EUR", Instant.parse("2071-03-05T00:00:00Z"), "APPLIED", null);
    // outside the window: the day after "to" starts at 00:00 of 2071-03-06
    insert(machine, milk, 9, "1.00", "EUR", Instant.parse("2071-03-06T00:00:00Z"), "APPLIED", null);

    Http.Response r =
        asOperator("/v1/sales/stats/daily?from=2071-03-01&to=2071-03-05&machineId=" + machine);

    List<Map<String, Object>> days = list(r, "days");
    assertThat(r.json().keySet()).containsExactlyInAnyOrder("days", "products");
    assertThat(days)
        .extracting(d -> d.get("date"))
        .containsExactly("2071-03-01", "2071-03-02", "2071-03-03", "2071-03-04", "2071-03-05");
    assertThat(days.get(0))
        .containsEntry("currency", "EUR")
        .containsEntry("salesCount", 2)
        .containsEntry("quantity", 3)
        .containsEntry("turnover", "5.10");
    assertThat(days.get(1))
        .containsEntry("salesCount", 0)
        .containsEntry("quantity", 0)
        .containsEntry("turnover", "0.00");
    assertThat(days.get(2)).containsEntry("turnover", "2.50");
    assertThat(days.get(3)).containsEntry("salesCount", 0);
    assertThat(days.get(4)).containsEntry("quantity", 3).containsEntry("turnover", "3.00");

    List<Map<String, Object>> products = list(r, "products");
    assertThat(products).hasSize(4);
    assertThat(products.get(0))
        .containsEntry("date", "2071-03-01")
        .containsEntry("productId", milk.toString())
        .containsEntry("quantity", 2)
        .containsEntry("turnover", "5.00");
    assertThat(products.get(1)).containsEntry("productId", eggs.toString());
  }

  @Test
  void dailyWithoutSalesUsesEurZeros() {
    Http.Response r =
        asOperator(
            "/v1/sales/stats/daily?from=2072-01-01&to=2072-01-02&machineId=" + UUID.randomUUID());

    List<Map<String, Object>> days = list(r, "days");
    assertThat(days).hasSize(2);
    assertThat(days.get(0)).containsEntry("currency", "EUR").containsEntry("turnover", "0.00");
    assertThat(list(r, "products")).isEmpty();
  }

  @Test
  void exportQuotesFieldsPerRfc4180() {
    UUID machine = UUID.randomUUID();
    UUID product = UUID.randomUUID();
    Fx sale = insert(machine, product, Instant.parse("2073-05-02T10:15:30Z"));
    jdbc.update(
        "INSERT INTO sales (sale_id, machine_id, slot_code, product_id, quantity,"
            + " unit_price_paid, currency, payment_method, occurred_at)"
            + " VALUES (?, ?, 'A,\"1', ?, 1, 1.5, 'EUR', 'CASH', '2073-05-02T11:00:00Z')",
        UUID.randomUUID(),
        machine,
        product);

    Http.Response r =
        asOperator("/v1/sales/export?from=2073-05-02&to=2073-05-02&machineId=" + machine);

    assertThat(r.status()).as(r.body()).isEqualTo(200);
    assertThat(r.header("Content-Type")).isEqualTo("text/csv;charset=UTF-8");
    assertThat(r.header("Content-Disposition"))
        .isEqualTo("attachment; filename=\"prodaja_2073-05-02_2073-05-02.csv\"");
    String[] lines = r.body().split("\r\n", -1);
    assertThat(lines).hasSize(4); // header, two rows, trailing empty after the last CRLF
    assertThat(lines[0]).isEqualTo(HEADER);
    assertThat(lines[1])
        .isEqualTo(
            sale.saleId()
                + ",2073-05-02T10:15:30Z,"
                + machine
                + ",A1,"
                + product
                + ",1,2.50,EUR,CARD,APPLIED");
    assertThat(lines[2]).contains(",\"A,\"\"1\",").endsWith(",1,1.50,EUR,CASH,PENDING");
  }

  @Test
  void exportStreamsMoreRowsThanOnePage() {
    UUID machine = UUID.randomUUID();
    UUID product = UUID.randomUUID();
    for (int i = 0; i < 1250; i++) {
      insert(machine, product, Instant.parse("2074-01-01T00:00:00Z").plusSeconds(i));
    }

    Http.Response r =
        asOperator("/v1/sales/export?from=2074-01-01&to=2074-01-01&machineId=" + machine);

    assertThat(r.body().split("\r\n")).hasSize(1251);
  }

  @Test
  void invalidWindowsAreRejectedAsJson() {
    for (String route : List.of("/v1/sales/stats/daily", "/v1/sales/export")) {
      assertInvalidField(asOperator(route + "?from=2071-01-01&to=2071-04-04"), "to"); // 94 days
      assertInvalidField(asOperator(route + "?from=2071-01-05&to=2071-01-04"), "from");
      assertInvalidField(asOperator(route + "?to=2071-01-04"), "from");
      assertThat(asOperator(route + "?from=2071-01-01&to=2071-04-02").status())
          .as(route + " 92 days is allowed")
          .isEqualTo(200);
    }
  }

  @Test
  void onlyGatewayCallersMayRead() {
    for (String route : List.of("/v1/sales/stats/daily", "/v1/sales/export")) {
      String q = route + "?from=2071-01-01&to=2071-01-02";
      assertThat(get(q, frontendApi()).status()).isEqualTo(200);
      assertError(get(q, product()), 403, "CALLER_NOT_ALLOWED");
      assertError(get(q, machine()), 403, "CALLER_NOT_ALLOWED");
    }
  }
}
