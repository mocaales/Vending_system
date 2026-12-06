package si.vending.sales.sales;

import java.io.IOException;
import java.io.Writer;
import java.util.List;

/** RFC 4180 CSV output: comma delimiter, CRLF line ends, quotes only where needed. */
final class CsvExport {

  static final List<String> HEADER =
      List.of(
          "saleId",
          "occurredAt",
          "machineId",
          "slotId",
          "productId",
          "quantity",
          "unitPricePaid",
          "currency",
          "paymentMethod",
          "inventoryState");

  private CsvExport() {}

  static String field(String value) {
    if (value.indexOf(',') < 0
        && value.indexOf('"') < 0
        && value.indexOf('\r') < 0
        && value.indexOf('\n') < 0) {
      return value;
    }
    return '"' + value.replace("\"", "\"\"") + '"';
  }

  static void row(Writer out, List<String> fields) throws IOException {
    for (int i = 0; i < fields.size(); i++) {
      if (i > 0) {
        out.write(',');
      }
      out.write(field(fields.get(i)));
    }
    out.write("\r\n");
  }
}
