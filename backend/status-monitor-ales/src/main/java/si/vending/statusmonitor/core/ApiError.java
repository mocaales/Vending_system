package si.vending.statusmonitor.core;

import io.swagger.v3.oas.annotations.media.Schema;

/** Uniform error body shared by the three monitors. */
@Schema(name = "Error")
public record ApiError(String code, String message, String traceId) {}
