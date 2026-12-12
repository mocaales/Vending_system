package si.vending.monitoring.core;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * One line per request: {@code GET /v1/sales -> 201 (12 ms)}. Path only (no query string, headers
 * or body). WARN for 4xx (except 404), ERROR for 5xx; health and OpenAPI polling only at DEBUG.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class AccessLogFilter extends OncePerRequestFilter {

  private static final Logger LOG = LoggerFactory.getLogger(AccessLogFilter.class);

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    long start = System.nanoTime();
    try {
      chain.doFilter(request, response);
    } finally {
      long millis = (System.nanoTime() - start) / 1_000_000;
      int status = response.getStatus();
      String path = request.getRequestURI();
      if (isPolling(path)) {
        LOG.debug("{} {} -> {} ({} ms)", request.getMethod(), path, status, millis);
      } else if (status >= 500) {
        LOG.error("{} {} -> {} ({} ms)", request.getMethod(), path, status, millis);
      } else if (status >= 400 && status != 404) {
        LOG.warn("{} {} -> {} ({} ms)", request.getMethod(), path, status, millis);
      } else {
        LOG.info("{} {} -> {} ({} ms)", request.getMethod(), path, status, millis);
      }
    }
  }

  private static boolean isPolling(String path) {
    return path.equals("/openapi.json")
        || path.equals("/v3/api-docs")
        || path.equals("/health")
        || path.startsWith("/health/");
  }
}
