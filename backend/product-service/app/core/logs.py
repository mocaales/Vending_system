"""Beleženje po pogodbi (docs/03 §12): vrstica na stdout in JSON zapis v RabbitMQ.

Enaka datoteka je v product-service, inventory-service in simulatorju (kopija, ne skupna knjižnica).
Correlation, metodo in URL zapis dobi iz atributov trace_id, method in url (nastavi jih klicatelj).
"""

import json
import logging
import queue
import re
import sys
import threading
import time
from uuid import uuid4

import pika

EXCHANGE = "vending.logs"
MAX_MESSAGE = 4000
QUEUE_SIZE = 10_000  # največ zapisov, ki čakajo na broker (docs/03 §12.3)
WARN_EVERY_SECONDS = 60
SENDER_THREAD = "log-amqp"

# Kontrolni znaki (tudi \r, \n) in ločili vrstic: z njimi bi vrednost iz zahteve razbila vrstico.
_CONTROL = re.compile("[\x00-\x1f\x7f-\x9f  ]")

_installed: list[logging.Handler] = []  # izvora, ki ju je dodal configure()


def clean(text: str | None, limit: int) -> str | None:
    """Kontrolne znake nadomesti s presledkom in besedilo skrajša; prazno besedilo je None."""
    if not text:
        return None
    return _CONTROL.sub(" ", text)[:limit]


def level_name(record: logging.LogRecord) -> str:
    if record.levelno >= logging.ERROR:
        return "ERROR"
    if record.levelno >= logging.WARNING:
        return "WARN"
    if record.levelno >= logging.INFO:
        return "INFO"
    return "DEBUG"


def to_entry(record: logging.LogRecord, service: str) -> dict:
    """JSON zapis pogodbe; method, url in correlationId so None zunaj HTTP zahteve."""
    message = record.getMessage()
    if record.exc_info:
        trace = logging.Formatter().formatException(record.exc_info)
        message += " | " + trace.replace("\n", " | ")  # sled napake v eni vrstici
    created = time.gmtime(record.created)
    millis = f"{int(record.msecs):03d}"
    entry = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S", created) + f".{millis}Z",
        "level": level_name(record),
        "service": service,
        "logger": clean(record.name, 200),
        "method": clean(getattr(record, "method", None), 16),
        "url": clean(getattr(record, "url", None), 512),
        "correlationId": clean(getattr(record, "trace_id", None), 64),
        "message": clean(message, MAX_MESSAGE) or "",
    }
    entry["line"] = (
        f"{time.strftime('%Y-%m-%d %H:%M:%S', created)},{millis} {entry['level']}"
        f" {entry['url'] or '-'} Correlation: {entry['correlationId'] or '-'}"
        f" [{service} {entry['logger'] or '-'}] - {entry['message']}"
    )
    return entry


class LineFormatter(logging.Formatter):
    """Vrstica za stdout (docs/03 §12.2), čas v UTC."""

    def __init__(self, service: str):
        super().__init__()
        self.service = service

    def format(self, record: logging.LogRecord) -> str:
        return to_entry(record, self.service)["line"]


class AmqpHandler(logging.Handler):
    """Zapise pošilja ena nit v ozadju, zato zahteva nikoli ne čaka na broker (docs/03 §12.3).
    Ko broker ni dosegljiv, zapisi čakajo v omejeni vrsti, nit pa se znova poveže z naraščajočim
    zamikom."""

    def __init__(self, service: str, host: str, port: int, user: str, password: str):
        super().__init__()
        self.service = service
        self.parameters = pika.ConnectionParameters(
            host,
            port,
            credentials=pika.PlainCredentials(user, password),
            connection_attempts=1,
            socket_timeout=2,
        )
        self.records: queue.Queue = queue.Queue(maxsize=QUEUE_SIZE)
        self.dropped = 0
        self.last_warning = 0.0
        self.stopped = threading.Event()
        threading.Thread(target=self._send_loop, name=SENDER_THREAD, daemon=True).start()

    def emit(self, record: logging.LogRecord) -> None:
        # Zapisi odjemalca pika in te niti bi v vrsto dodajali lastne težave s povezavo.
        if record.name.startswith("pika") or threading.current_thread().name == SENDER_THREAD:
            return
        try:
            # message_id je določen ob nastanku: ponovno poslan zapis je isti (deduplikacija)
            self.records.put_nowait((str(uuid4()), to_entry(record, self.service)))
        except queue.Full:
            self.dropped += 1
            self._warn(f"queue is full, dropped {self.dropped} record(s)")
        except Exception:
            self.handleError(record)

    def close(self) -> None:
        self.stopped.set()
        super().close()

    def _send_loop(self) -> None:
        connection = None
        channel = None
        pending = None
        pause = 1
        while not self.stopped.is_set():
            if pending is None:
                try:
                    pending = self.records.get(timeout=0.5)
                except queue.Empty:
                    continue
            try:
                if channel is None:
                    connection = pika.BlockingConnection(self.parameters)
                    channel = connection.channel()
                    channel.exchange_declare(EXCHANGE, "topic", durable=True)
                    channel.confirm_delivery()  # zapis je poslan šele, ko ga broker potrdi
                self._publish(channel, *pending)
                pending = None
                pause = 1
            except Exception as error:  # broker ni dosegljiv ali je prekinil povezavo
                self._warn(f"broker not reachable ({type(error).__name__}), retry in {pause} s")
                _close(connection)
                connection = channel = None
                self.stopped.wait(pause)
                pause = min(pause * 2, 30)
        _close(connection)

    def _publish(self, channel, message_id: str, entry: dict) -> None:
        channel.basic_publish(
            EXCHANGE,
            f"logs.{self.service}.{entry['level'].lower()}",
            json.dumps(entry, ensure_ascii=False).encode(),
            pika.BasicProperties(
                message_id=message_id,
                correlation_id=entry["correlationId"],
                content_type="application/json",
                delivery_mode=2,
                app_id=self.service,
            ),
        )

    def _warn(self, text: str) -> None:
        """Največ eno opozorilo na minuto, na stderr (ne prek logging, sicer bi se ponavljalo)."""
        now = time.monotonic()
        if now - self.last_warning >= WARN_EVERY_SECONDS:
            self.last_warning = now
            print(f"[log-amqp] {text}", file=sys.stderr)


def _close(connection) -> None:
    try:
        if connection is not None and connection.is_open:
            connection.close()
    except Exception:
        pass  # povezava je že prekinjena


def configure(service: str, level: str, rabbitmq: dict | None) -> None:
    """Korenski logger piše na stdout in, če je `rabbitmq` podan, še v RabbitMQ.
    Ponoven klic (npr. v testih) zamenja izvora, ki ju je dodal prejšnji klic."""
    root = logging.getLogger()
    for handler in _installed:
        root.removeHandler(handler)
        handler.close()
    _installed.clear()

    stdout = logging.StreamHandler(sys.stdout)
    stdout.setFormatter(LineFormatter(service))
    _installed.append(stdout)
    if rabbitmq:
        _installed.append(AmqpHandler(service, **rabbitmq))
    for handler in _installed:
        root.addHandler(handler)
    root.setLevel(level)
    # Odjemalca beležita sama: httpx bi na INFO izpisal URL s poizvedbenim nizom, pika pa
    # podrobnosti vsake povezave.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("pika").setLevel(logging.WARNING)
    # uvicorn ima svoj izvor; njegovi zapisi (zagon, napake) naj gredo skozi iste izvore.
    logging.getLogger("uvicorn").handlers.clear()
    logging.getLogger("uvicorn").propagate = True
