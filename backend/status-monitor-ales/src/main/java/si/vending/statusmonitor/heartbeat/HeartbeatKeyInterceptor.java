package si.vending.statusmonitor.heartbeat;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import org.springframework.http.HttpStatus;
import org.springframework.web.servlet.HandlerInterceptor;
import si.vending.statusmonitor.core.ApiException;

/**
 * Checks {@code X-Heartbeat-Key} on {@code POST /heartbeats} before the body is read. The keys are
 * compared by their SHA-256 digests in constant time; the key is never logged or echoed.
 */
public class HeartbeatKeyInterceptor implements HandlerInterceptor {

  public static final String HEADER = "X-Heartbeat-Key";

  private final byte[] expectedDigest;

  public HeartbeatKeyInterceptor(String apiKey) {
    this.expectedDigest = sha256(apiKey);
  }

  @Override
  public boolean preHandle(
      HttpServletRequest request, HttpServletResponse response, Object handler) {
    if (!"POST".equals(request.getMethod())) {
      return true;
    }
    String provided = request.getHeader(HEADER);
    if (provided == null || !MessageDigest.isEqual(sha256(provided), expectedDigest)) {
      throw new ApiException(
          HttpStatus.UNAUTHORIZED,
          "UNAUTHENTICATED",
          "A valid X-Heartbeat-Key header is required.");
    }
    return true;
  }

  private static byte[] sha256(String value) {
    try {
      return MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }
}
