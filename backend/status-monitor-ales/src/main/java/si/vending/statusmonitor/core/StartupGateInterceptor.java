package si.vending.statusmonitor.core;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.util.function.BooleanSupplier;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * The port opens before the schema exists (the free plan starts slowly, so the platform must see
 * the port early). Until the migration is done, data calls get 503 DEPENDENCY_UNAVAILABLE.
 */
public class StartupGateInterceptor implements HandlerInterceptor {

  private final BooleanSupplier migrated;

  public StartupGateInterceptor(BooleanSupplier migrated) {
    this.migrated = migrated;
  }

  @Override
  public boolean preHandle(
      HttpServletRequest request, HttpServletResponse response, Object handler) {
    if (!migrated.getAsBoolean()) {
      throw new DependencyUnavailableException("The service is starting; try again shortly.");
    }
    return true;
  }
}
