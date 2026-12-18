package si.vending.statusmonitor.core;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.Set;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import si.vending.statusmonitor.heartbeat.HeartbeatProperties;

/**
 * CORS for the Web UI: only the origins in CORS_ORIGINS and only GET. A foreign origin gets the
 * normal response without the CORS headers, so the browser blocks it; nothing else is changed.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
public class CorsFilter extends OncePerRequestFilter {

  private final Set<String> allowed;

  public CorsFilter(HeartbeatProperties properties) {
    this.allowed = Set.copyOf(properties.corsOrigins());
  }

  @Override
  protected void doFilterInternal(
      HttpServletRequest request, HttpServletResponse response, FilterChain chain)
      throws ServletException, IOException {
    String origin = request.getHeader(HttpHeaders.ORIGIN);
    if (origin == null) {
      chain.doFilter(request, response);
      return;
    }
    response.addHeader(HttpHeaders.VARY, HttpHeaders.ORIGIN);
    if (allowed.contains(origin)) {
      String requested = request.getHeader(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD);
      if ("OPTIONS".equals(request.getMethod()) && requested != null) {
        if ("GET".equals(requested)) {
          response.setHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin);
          response.setHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_METHODS, "GET");
          String headers = request.getHeader(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS);
          if (headers != null) {
            response.setHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, headers);
          }
          response.setHeader(HttpHeaders.ACCESS_CONTROL_MAX_AGE, "3600");
          response.setStatus(HttpServletResponse.SC_NO_CONTENT);
          return;
        }
      } else if ("GET".equals(request.getMethod())) {
        response.setHeader(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin);
        response.setHeader(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, TraceIdFilter.HEADER);
      }
    }
    chain.doFilter(request, response);
  }
}
