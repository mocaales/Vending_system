package si.vending.monitoring.alert;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/** Response models of the alert routes; the request bodies are validated by hand. */
public final class AlertDtos {

  private AlertDtos() {}

  public record Notification(String status, int attempts) {}

  /** A slot of a LOW_STOCK or EXPIRING_SOON alert; each type has its own slot shape. */
  public sealed interface AlertSlot permits LowStockSlot, ExpiringSoonSlot {
    String slotCode();

    UUID productId();

    int quantity();
  }

  public record LowStockSlot(String slotCode, UUID productId, int quantity, int lowStockThreshold)
      implements AlertSlot {}

  public record ExpiringSoonSlot(
      String slotCode, UUID productId, String batchCode, LocalDate expiryDate, int quantity)
      implements AlertSlot {}

  /** {@code slots} is present only for LOW_STOCK and EXPIRING_SOON alerts. */
  public record AlertOut(
      UUID id,
      UUID machineId,
      String type,
      String status,
      Instant openedAt,
      Instant acknowledgedAt,
      UUID acknowledgedBy,
      Instant resolvedAt,
      UUID resolvedBy,
      String resolution,
      String resolutionNote,
      Instant escalatedAt,
      Notification notification,
      @JsonInclude(JsonInclude.Include.NON_NULL) List<? extends AlertSlot> slots) {}

  public record Report(
      UUID machineId, String type, long version, List<? extends AlertSlot> slots) {}

  public record ReportResult(String outcome, AlertOut alert) {}
}
