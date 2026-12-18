package si.vending.statusmonitor.core;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.dao.TransientDataAccessResourceException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;
import org.springframework.web.servlet.resource.NoResourceFoundException;

/** Maps every failure to the uniform body {@code {code, message, traceId}}; no internals. */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

  private static final Logger LOG = LoggerFactory.getLogger(GlobalExceptionHandler.class);

  @ExceptionHandler(ApiException.class)
  ResponseEntity<Object> handleApi(ApiException e) {
    return respond(e.status(), e.code(), e.getMessage(), null);
  }

  /** Database asleep, restarting or too slow: the caller can retry later. */
  @ExceptionHandler({
    DataAccessResourceFailureException.class,
    QueryTimeoutException.class,
    TransientDataAccessResourceException.class
  })
  ResponseEntity<Object> handleDatabaseDown(Exception e) {
    LOG.warn("Database not reachable: {}", e.getClass().getSimpleName());
    return respond(
        HttpStatus.SERVICE_UNAVAILABLE,
        "DEPENDENCY_UNAVAILABLE",
        "Database is not reachable.",
        null);
  }

  @ExceptionHandler(Exception.class)
  ResponseEntity<Object> handleUnexpected(Exception e) {
    LOG.error("Unhandled exception", e);
    return respond(
        HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Unexpected server error.", null);
  }

  @Override
  protected ResponseEntity<Object> handleHttpMessageNotReadable(
      HttpMessageNotReadableException ex,
      HttpHeaders headers,
      HttpStatusCode status,
      WebRequest request) {
    return respond(
        HttpStatus.UNPROCESSABLE_ENTITY,
        "VALIDATION_ERROR",
        "The request body must be a JSON object.",
        null);
  }

  @Override
  protected ResponseEntity<Object> handleHttpMediaTypeNotSupported(
      HttpMediaTypeNotSupportedException ex,
      HttpHeaders headers,
      HttpStatusCode status,
      WebRequest request) {
    return respond(
        HttpStatus.UNPROCESSABLE_ENTITY,
        "VALIDATION_ERROR",
        "The Content-Type must be application/json.",
        null);
  }

  @Override
  protected ResponseEntity<Object> handleNoResourceFoundException(
      NoResourceFoundException ex, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    return respond(HttpStatus.NOT_FOUND, "NOT_FOUND", "Resource not found.", null);
  }

  @Override
  protected ResponseEntity<Object> handleExceptionInternal(
      Exception ex, Object body, HttpHeaders headers, HttpStatusCode status, WebRequest request) {
    HttpStatus resolved = HttpStatus.resolve(status.value());
    if (resolved == null || resolved.is5xxServerError()) {
      LOG.error("Unhandled exception", ex);
      return respond(
          HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Unexpected server error.", null);
    }
    String code =
        switch (resolved) {
          case NOT_FOUND -> "NOT_FOUND";
          case METHOD_NOT_ALLOWED -> "METHOD_NOT_ALLOWED";
          case NOT_ACCEPTABLE -> "NOT_ACCEPTABLE";
          default -> "BAD_REQUEST";
        };
    return respond(resolved, code, resolved.getReasonPhrase() + ".", headers);
  }

  private ResponseEntity<Object> respond(
      HttpStatus status, String code, String message, HttpHeaders headers) {
    ApiError body = new ApiError(code, message, MDC.get(TraceIdFilter.MDC_KEY));
    ResponseEntity.BodyBuilder builder = ResponseEntity.status(status);
    if (headers != null && headers.containsHeader(HttpHeaders.ALLOW)) {
      builder.header(HttpHeaders.ALLOW, headers.getFirst(HttpHeaders.ALLOW));
    }
    return builder.body(body);
  }
}
