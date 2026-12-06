package si.vending.sales.sales;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.io.IOException;
import java.io.Writer;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import si.vending.sales.core.AllowedCallers;
import si.vending.sales.core.ApiError;
import si.vending.sales.core.CallerIdentity;
import si.vending.sales.core.Page;
import si.vending.sales.core.PageParams;
import si.vending.sales.sales.SaleDtos.DailyStatsOut;
import si.vending.sales.sales.SaleDtos.ReconciliationIn;
import si.vending.sales.sales.SaleDtos.ReconciliationState;
import si.vending.sales.sales.SaleDtos.SaleEvent;
import si.vending.sales.sales.SaleDtos.SaleOut;
import si.vending.sales.sales.SaleDtos.SalesStatsOut;

@RestController
@RequestMapping("/v1/sales")
public class SaleController {

  /** Top-product count of the statistics: default 5, 1..20; stated once, here. */
  private static final int TOP_MAX = 20;

  /** Rows per database page of the CSV export. */
  private static final int EXPORT_PAGE = 500;

  private final SaleService service;
  private final SaleQueryService queries;

  public SaleController(SaleService service, SaleQueryService queries) {
    this.service = service;
    this.queries = queries;
  }

  @Operation(operationId = "recordSale", summary = "Record a sale")
  @ApiResponse(responseCode = "201", description = "Sale accepted and stored.")
  @ApiResponse(responseCode = "200", description = "Same saleId and content seen before.")
  @ApiResponse(
      responseCode = "403",
      description = "MACHINE_KEY_MISMATCH or CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "409",
      description = "SALE_ID_CONFLICT",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "422",
      description = "VALIDATION_ERROR, REFERENCE_NOT_FOUND or TIMESTAMP_OUT_OF_RANGE",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {},
      machine = true)
  @PostMapping
  public ResponseEntity<SaleOut> record(
      @Valid @RequestBody SaleEvent body, HttpServletRequest request) {
    // the identity the guard resolved (gateway token plus exactly one machine id), never the header
    UUID machineId = CallerIdentity.require(request, CallerIdentity.Kind.MACHINE).id();
    SaleService.Recorded result = service.record(body, machineId);
    return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
        .body(result.sale());
  }

  @Operation(operationId = "listSales", summary = "List sales")
  @ApiResponse(responseCode = "200", description = "Page of sales, newest first.")
  @ApiResponse(
      responseCode = "400",
      description = "BAD_REQUEST",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "403",
      description = "CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "422",
      description = "VALIDATION_ERROR",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {"gateway", "product"},
      operator = true)
  @GetMapping
  public Page<SaleOut> list(
      @RequestParam(required = false) UUID machineId,
      @RequestParam(required = false) UUID productId,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(required = false) ReconciliationState reconciliation,
      @Valid PageParams page) {
    return queries.list(
        machineId, productId, from, to, reconciliation, page.limit(), page.offset());
  }

  @Operation(operationId = "getSalesStats", summary = "Sales statistics over all machines")
  @ApiResponse(responseCode = "200", description = "Aggregated figures.")
  @ApiResponse(
      responseCode = "400",
      description = "BAD_REQUEST",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "403",
      description = "CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "422",
      description = "VALIDATION_ERROR",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {"gateway"},
      operator = true)
  @GetMapping("/stats")
  public SalesStatsOut stats(
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(defaultValue = "5") @Min(1) @Max(TOP_MAX) int top) {
    return queries.stats(null, from, to, top);
  }

  @Operation(operationId = "getDailySalesStats", summary = "Daily sales series (UTC dates)")
  @ApiResponse(responseCode = "200", description = "Every date of the window, zeros when quiet.")
  @ApiResponse(
      responseCode = "400",
      description = "BAD_REQUEST",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "403",
      description = "CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "422",
      description = "VALIDATION_ERROR",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {"gateway"},
      operator = true)
  @GetMapping("/stats/daily")
  public DailyStatsOut dailyStats(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) UUID machineId) {
    return queries.daily(machineId, SaleQueryService.window(from, to));
  }

  @Operation(operationId = "exportSales", summary = "Export sales as CSV (streamed)")
  @ApiResponse(
      responseCode = "200",
      description = "CSV file, one row per sale.",
      content = @Content(mediaType = "text/csv", schema = @Schema(type = "string")))
  @ApiResponse(
      responseCode = "400",
      description = "BAD_REQUEST",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "403",
      description = "CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "422",
      description = "VALIDATION_ERROR",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {"gateway"},
      operator = true)
  @GetMapping("/export")
  public void export(
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
      @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
      @RequestParam(required = false) UUID machineId,
      HttpServletResponse response)
      throws IOException {
    // validated before the first byte, so a rejected request is still a JSON error
    SaleQueryService.DayWindow window = SaleQueryService.window(from, to);
    response.setContentType("text/csv");
    response.setCharacterEncoding("UTF-8");
    response.setHeader(
        "Content-Disposition", "attachment; filename=\"prodaja_" + from + "_" + to + ".csv\"");
    Writer out = response.getWriter();
    CsvExport.row(out, CsvExport.HEADER);
    OffsetDateTime afterAt = null;
    UUID afterId = null;
    List<SaleQueryRepository.ExportRow> page;
    do {
      page = queries.exportPage(machineId, window, afterAt, afterId, EXPORT_PAGE);
      for (SaleQueryRepository.ExportRow r : page) {
        CsvExport.row(
            out,
            List.of(
                r.saleId().toString(),
                r.occurredAt().toInstant().toString(),
                r.machineId().toString(),
                r.slotId(),
                r.productId().toString(),
                Integer.toString(r.quantity()),
                r.unitPricePaid(),
                r.currency(),
                r.paymentMethod(),
                r.inventoryState()));
        afterAt = r.occurredAt();
        afterId = r.saleId();
      }
      out.flush();
    } while (page.size() == EXPORT_PAGE);
  }

  @Operation(operationId = "getMachineSalesStats", summary = "Sales statistics of one machine")
  @ApiResponse(responseCode = "200", description = "Aggregated figures of the machine.")
  @ApiResponse(
      responseCode = "400",
      description = "BAD_REQUEST",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "403",
      description = "CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "422",
      description = "VALIDATION_ERROR",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {"gateway"},
      operator = true)
  @GetMapping("/stats/{machineId}")
  public SalesStatsOut machineStats(
      @PathVariable UUID machineId,
      @RequestParam(required = false) Instant from,
      @RequestParam(required = false) Instant to,
      @RequestParam(defaultValue = "5") @Min(1) @Max(TOP_MAX) int top) {
    return queries.stats(machineId, from, to, top);
  }

  @Operation(operationId = "getSale", summary = "Get a sale")
  @ApiResponse(responseCode = "200", description = "The sale.")
  @ApiResponse(
      responseCode = "400",
      description = "BAD_REQUEST",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "403",
      description = "CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "404",
      description = "SALE_NOT_FOUND",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {"gateway"},
      operator = true)
  @GetMapping("/{saleId}")
  public SaleOut get(@PathVariable UUID saleId) {
    return queries.get(saleId);
  }

  @Operation(operationId = "resolveReconciliation", summary = "Close a stock mismatch")
  @ApiResponse(responseCode = "200", description = "The sale with its reconciliation record.")
  @ApiResponse(
      responseCode = "400",
      description = "BAD_REQUEST",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "403",
      description = "CALLER_NOT_ALLOWED",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "404",
      description = "SALE_NOT_FOUND",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "409",
      description = "INVALID_STATE_TRANSITION",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @ApiResponse(
      responseCode = "422",
      description = "VALIDATION_ERROR",
      content = @Content(schema = @Schema(implementation = ApiError.class)))
  @AllowedCallers(
      value = {},
      operator = true)
  @PutMapping("/{saleId}/reconciliation")
  public SaleOut resolveReconciliation(
      @PathVariable UUID saleId,
      @Valid @RequestBody ReconciliationIn body,
      HttpServletRequest request) {
    UUID operatorId = CallerIdentity.require(request, CallerIdentity.Kind.OPERATOR).id();
    return queries.resolve(saleId, body, operatorId);
  }
}
