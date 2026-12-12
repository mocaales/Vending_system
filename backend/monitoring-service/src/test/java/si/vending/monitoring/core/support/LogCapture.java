package si.vending.monitoring.core.support;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import java.util.List;
import org.slf4j.LoggerFactory;
import si.vending.logging.LogFormat;

/** Records everything the service logs while a test runs (issue #199). */
public final class LogCapture implements AutoCloseable {

  private final Logger root = (Logger) LoggerFactory.getLogger(Logger.ROOT_LOGGER_NAME);
  private final ListAppender<ILoggingEvent> appender = new ListAppender<>();

  public LogCapture() {
    appender.setContext(root.getLoggerContext());
    appender.start();
    root.addAppender(appender);
  }

  public List<ILoggingEvent> events() {
    return List.copyOf(appender.list);
  }

  /** Events of the loggers whose simple class name is one of {@code names}. */
  public List<ILoggingEvent> from(String... names) {
    List<String> wanted = List.of(names);
    return events().stream()
        .filter(e ->
            wanted.contains(e.getLoggerName().substring(e.getLoggerName().lastIndexOf('.') + 1)))
        .toList();
  }

  /** The stdout line of the contract, as written by the real appender. */
  public static String line(ILoggingEvent event) {
    return LogFormat.line(event, "test-service");
  }

  @Override
  public void close() {
    root.detachAppender(appender);
  }
}
