package si.vending.statusmonitor.core;

import org.springframework.http.HttpStatus;

/** The database cannot be reached (asleep, restarting, timed out). */
public class DependencyUnavailableException extends ApiException {

  public DependencyUnavailableException(String message) {
    super(HttpStatus.SERVICE_UNAVAILABLE, "DEPENDENCY_UNAVAILABLE", message);
  }
}
