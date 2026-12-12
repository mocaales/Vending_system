package si.vending.logging;

import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.AppenderBase;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageDeliveryMode;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.amqp.rabbit.core.RabbitTemplate;

/**
 * Publishes every log record to the topic exchange {@code vending.logs} (routing key {@code
 * logs.<service>.<level>}). It never blocks, fails or slows the caller: records are formatted on
 * the calling thread (microseconds), put into a bounded queue (a full queue drops the record) and
 * sent by one background thread that retries with a growing pause while the broker is unreachable.
 * Stdout logging is independent of it.
 */
public class AmqpLogAppender extends AppenderBase<ILoggingEvent> {

  private static final long WARN_EVERY_MS = 60_000;

  private boolean enabled;
  private String host;
  private int port = 5672;
  private String user;
  private String password;
  private String service = "app";
  private String exchange = "vending.logs";
  private int queueSize = 10_000;
  private int connectTimeoutMs = 2_000;

  private BlockingQueue<Record> queue;
  private CachingConnectionFactory connectionFactory;
  private Thread sender;
  private final AtomicLong dropped = new AtomicLong();
  private volatile long lastWarning;

  record Record(
      String messageId, String routingKey, String correlationId, long timestamp, byte[] body) {}

  public void setEnabled(boolean enabled) {
    this.enabled = enabled;
  }

  public boolean isEnabled() {
    return enabled;
  }

  public void setHost(String host) {
    this.host = host;
  }

  public void setPort(int port) {
    this.port = port;
  }

  public void setUser(String user) {
    this.user = user;
  }

  public void setPassword(String password) {
    this.password = password;
  }

  public void setService(String service) {
    this.service = service;
  }

  public void setExchange(String exchange) {
    this.exchange = exchange;
  }

  public void setQueueSize(int queueSize) {
    this.queueSize = queueSize;
  }

  public void setConnectTimeoutMs(int connectTimeoutMs) {
    this.connectTimeoutMs = connectTimeoutMs;
  }

  @Override
  public void start() {
    if (enabled && (host == null || host.isBlank())) {
      warn("AMQP log publishing is enabled but RABBITMQ_HOST is empty; publishing is off.");
      enabled = false;
    }
    if (enabled) {
      queue = new ArrayBlockingQueue<>(queueSize);
      CachingConnectionFactory factory = new CachingConnectionFactory(host, port);
      if (user != null && !user.isEmpty()) {
        factory.setUsername(user);
        factory.setPassword(password == null ? "" : password);
      }
      factory.setConnectionTimeout(connectTimeoutMs);
      factory.setExecutor(
          Executors.newCachedThreadPool(runnable -> {
            Thread thread = new Thread(runnable, "log-amqp-client");
            thread.setDaemon(true);
            return thread;
          }));
      connectionFactory = factory;
      sender = new Thread(this::sendLoop, "log-amqp-sender");
      sender.setDaemon(true);
      sender.start();
    }
    super.start();
  }

  @Override
  public void stop() {
    super.stop();
    if (sender != null) {
      sender.interrupt();
      sender = null;
    }
    if (connectionFactory != null) {
      connectionFactory.destroy();
      connectionFactory = null;
    }
  }

  @Override
  protected void append(ILoggingEvent event) {
    if (!enabled || queue == null) {
      return;
    }
    if (isOwnTraffic(event)) {
      return;
    }
    Record record =
        new Record(
            UUID.randomUUID().toString(),
            "logs." + service + "." + LogFormat.level(event).toLowerCase(Locale.ROOT),
            LogFormat.correlationId(event),
            event.getTimeStamp(),
            LogFormat.json(event, service).getBytes(StandardCharsets.UTF_8));
    if (!queue.offer(record)) {
      dropped.incrementAndGet();
      long now = System.currentTimeMillis();
      if (now - lastWarning > WARN_EVERY_MS) {
        lastWarning = now;
        warn("AMQP log queue is full, dropped " + dropped.getAndSet(0) + " records.");
      }
    }
  }

  private void sendLoop() {
    RabbitTemplate template = new RabbitTemplate(connectionFactory);
    long pause = 1_000;
    Record pending = null;
    try {
      while (!Thread.currentThread().isInterrupted()) {
        if (pending == null) {
          pending = queue.take();
        }
        try {
          template.send(exchange, pending.routingKey(), message(pending));
          pending = null;
          pause = 1_000;
        } catch (RuntimeException e) {
          long now = System.currentTimeMillis();
          if (now - lastWarning > WARN_EVERY_MS) {
            lastWarning = now;
            warn("AMQP log publishing failed (" + e.getClass().getSimpleName() + "); retrying.");
          }
          Thread.sleep(pause);
          pause = Math.min(pause * 2, 30_000);
        }
      }
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
    }
  }

  /**
   * Events of the broker client itself (reconnect attempts, failures) and of this appender's own
   * threads must never be published: that would feed the queue with its own connection trouble.
   */
  static boolean isOwnTraffic(ILoggingEvent event) {
    String logger = event.getLoggerName();
    String thread = event.getThreadName();
    return (logger != null
            && (logger.startsWith("org.springframework.amqp") || logger.startsWith("com.rabbitmq")))
        || (thread != null && thread.startsWith("log-amqp-"));
  }

  private Message message(Record record) {
    return buildMessage(record, service);
  }

  /** The message id is fixed per record, so a retried send is the same message (dedupe key). */
  static Message buildMessage(Record record, String service) {
    MessageProperties props = new MessageProperties();
    props.setMessageId(record.messageId());
    if (record.correlationId() != null) {
      props.setCorrelationId(record.correlationId());
    }
    props.setContentType(MessageProperties.CONTENT_TYPE_JSON);
    props.setContentEncoding("UTF-8");
    props.setDeliveryMode(MessageDeliveryMode.PERSISTENT);
    props.setAppId(service);
    props.setTimestamp(new Date(record.timestamp()));
    return new Message(record.body(), props);
  }

  /** Never through the logging system itself (it would recurse). */
  private static void warn(String text) {
    System.err.println("[log-amqp] " + text);
  }
}
