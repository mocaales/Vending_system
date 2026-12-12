package si.vending.logging;

import java.util.UUID;
import java.util.regex.Pattern;
import org.slf4j.MDC;

/**
 * Correlation id of work that has no HTTP request (outbox workers, scheduled jobs). Opens the
 * stored trace id of the request that caused the work, or a fresh UUID, in the logging context;
 * {@code method} and {@code url} stay unset (written as {@code -}). Closing restores what was there
 * before, so a pass can nest one scope per entry.
 */
public final class Correlation implements AutoCloseable {

  private static final String TRACE_ID = "traceId";
  private static final String METHOD = "method";
  private static final String URL = "url";
  private static final Pattern VALID = Pattern.compile("[A-Za-z0-9._-]{1,64}");

  private final String id;
  private final String previousTraceId;
  private final String previousMethod;
  private final String previousUrl;

  private Correlation(String stored) {
    this.id =
        stored != null && VALID.matcher(stored).matches() ? stored : UUID.randomUUID().toString();
    this.previousTraceId = MDC.get(TRACE_ID);
    this.previousMethod = MDC.get(METHOD);
    this.previousUrl = MDC.get(URL);
    MDC.put(TRACE_ID, id);
    MDC.remove(METHOD);
    MDC.remove(URL);
  }

  /** Scope with the stored trace id (when present and well formed) or a new UUID. */
  public static Correlation open(String storedTraceId) {
    return new Correlation(storedTraceId);
  }

  /** The id in effect inside this scope. */
  public String id() {
    return id;
  }

  @Override
  public void close() {
    restore(TRACE_ID, previousTraceId);
    restore(METHOD, previousMethod);
    restore(URL, previousUrl);
  }

  private static void restore(String key, String value) {
    if (value == null) {
      MDC.remove(key);
    } else {
      MDC.put(key, value);
    }
  }
}
