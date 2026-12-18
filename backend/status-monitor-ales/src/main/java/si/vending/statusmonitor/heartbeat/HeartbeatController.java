package si.vending.statusmonitor.heartbeat;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import si.vending.statusmonitor.core.ApiException;
import si.vending.statusmonitor.heartbeat.Dtos.HeartbeatOut;
import si.vending.statusmonitor.heartbeat.Dtos.HeartbeatPage;
import si.vending.statusmonitor.heartbeat.Dtos.StatusDetail;
import si.vending.statusmonitor.heartbeat.Dtos.StatusList;
import tools.jackson.databind.JsonNode;

/**
 * The four calls of the contract. Every validation problem is a 422; the body is read as a tree so
 * that fractions, strings and unknown fields are rejected exactly as the contract says.
 */
@RestController
public class HeartbeatController {

  private static final Set<String> FIELDS = Set.of("imeStoritve", "status", "odzivniCasMs");
  private static final int DEFAULT_LIMIT = 100;
  private static final int MAX_LIMIT = 1000;

  private final HeartbeatService service;

  public HeartbeatController(HeartbeatService service) {
    this.service = service;
  }

  @PostMapping("/heartbeats")
  @Operation(operationId = "recordHeartbeat")
  @ApiResponse(responseCode = "201")
  @ApiResponse(responseCode = "401")
  @ApiResponse(responseCode = "422")
  @ApiResponse(responseCode = "503")
  public ResponseEntity<HeartbeatOut> record(@RequestBody JsonNode body) {
    if (body == null || !body.isObject()) {
      throw ApiException.invalid("The request body must be a JSON object.");
    }
    for (String field : body.propertyNames()) {
      if (!FIELDS.contains(field)) {
        throw ApiException.invalid("Unknown field: " + field + ".");
      }
    }
    String name = requireString(body, "imeStoritve");
    if (!HeartbeatProperties.NAME.matcher(name).matches()) {
      throw ApiException.invalid("imeStoritve must match ^[a-z0-9][a-z0-9-]{0,62}$.");
    }
    String status = requireString(body, "status");
    if (!status.equals("UP") && !status.equals("DOWN")) {
      throw ApiException.invalid("status must be UP or DOWN.");
    }
    JsonNode ms = body.get("odzivniCasMs");
    if (ms == null
        || !ms.isIntegralNumber()
        || !ms.canConvertToInt()
        || ms.intValue() < 0
        || ms.intValue() > 600000) {
      throw ApiException.invalid("odzivniCasMs must be an integer from 0 to 600000.");
    }
    return ResponseEntity.status(HttpStatus.CREATED)
        .body(service.record(name, status, ms.intValue()));
  }

  @GetMapping("/status")
  @Operation(operationId = "listStatus")
  @ApiResponse(responseCode = "200")
  @ApiResponse(responseCode = "503")
  public StatusList status() {
    return service.list();
  }

  @GetMapping("/status/{imeStoritve}")
  @Operation(operationId = "getStatus")
  @ApiResponse(responseCode = "200")
  @ApiResponse(responseCode = "404")
  @ApiResponse(responseCode = "422")
  @ApiResponse(responseCode = "503")
  public StatusDetail detail(@PathVariable("imeStoritve") String name) {
    return service.detail(validName(name));
  }

  @GetMapping("/heartbeats/{imeStoritve}")
  @Operation(operationId = "listHeartbeats")
  @ApiResponse(responseCode = "200")
  @ApiResponse(responseCode = "404")
  @ApiResponse(responseCode = "422")
  @ApiResponse(responseCode = "503")
  public HeartbeatPage history(
      @PathVariable("imeStoritve") String name,
      @RequestParam(name = "limit", required = false) String limit,
      @RequestParam(name = "offset", required = false) String offset) {
    String valid = validName(name);
    return service.history(
        valid,
        number(limit, "limit", 1, MAX_LIMIT, DEFAULT_LIMIT),
        number(offset, "offset", 0, Integer.MAX_VALUE, 0));
  }

  private static String requireString(JsonNode body, String field) {
    JsonNode node = body.get(field);
    if (node == null || !node.isString()) {
      throw ApiException.invalid(field + " is required and must be a string.");
    }
    return node.stringValue();
  }

  private static String validName(String name) {
    if (!HeartbeatProperties.NAME.matcher(name).matches()) {
      throw ApiException.invalid("imeStoritve must match ^[a-z0-9][a-z0-9-]{0,62}$.");
    }
    return name;
  }

  private static int number(String raw, String field, int min, int max, int fallback) {
    if (raw == null) {
      return fallback;
    }
    if (!raw.matches("\\d{1,9}")) {
      throw ApiException.invalid(field + " must be an integer from " + min + ".");
    }
    int value = Integer.parseInt(raw);
    if (value < min || value > max) {
      throw ApiException.invalid(field + " must be between " + min + " and " + max + ".");
    }
    return value;
  }
}
