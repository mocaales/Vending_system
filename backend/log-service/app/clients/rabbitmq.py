"""Branje vrste vending.logs.q v RabbitMQ (pika).

Sporočila beremo z basic_get brez samodejne potrditve: potrdimo (ack) jih šele, ko so shranjena.
Če povezava pade pred potrditvijo, jih broker sam vrne v vrsto.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass

import pika
from pika.adapters.blocking_connection import BlockingChannel
from pika.exceptions import AMQPError

from app.core.config import rabbitmq_settings
from app.core.errors import ApiError

QUEUE = "vending.logs.q"


@dataclass
class QueueMessage:
    tag: int  # delivery tag za potrditev
    message_id: str | None  # AMQP lastnost message_id
    body: bytes


class LogQueue:
    def __init__(self, channel: BlockingChannel):
        self.channel = channel

    def take(self, limit: int) -> list[QueueMessage]:
        """Vzame največ `limit` sporočil (ali do prazne vrste); še niso potrjena."""
        messages = []
        while len(messages) < limit:
            method, properties, body = self.channel.basic_get(QUEUE, auto_ack=False)
            if method is None:  # vrsta je prazna
                break
            messages.append(QueueMessage(method.delivery_tag, properties.message_id, body))
        return messages

    def ack_until(self, tag: int) -> None:
        """Potrdi vsa sporočila do vključno `tag`; broker jih izbriše."""
        self.channel.basic_ack(tag, multiple=True)

    def requeue_until(self, tag: int) -> None:
        """Vrne vsa sporočila do vključno `tag` v vrsto; nič se ne izgubi."""
        self.channel.basic_nack(tag, multiple=True, requeue=True)

    def remaining(self) -> int:
        """Koliko sporočil še čaka v vrsti."""
        return self.channel.queue_declare(QUEUE, passive=True).method.message_count


@contextmanager
def open_log_queue() -> Iterator[LogQueue]:
    """Povezava za en klic; nedosegljiv broker -> 503 BROKER_UNAVAILABLE."""
    settings = rabbitmq_settings()
    parameters = pika.ConnectionParameters(
        host=settings["host"],
        port=settings["port"],
        credentials=pika.PlainCredentials(settings["user"], settings["password"]),
        connection_attempts=1,
        socket_timeout=3,
        blocked_connection_timeout=10,
    )
    try:
        connection = pika.BlockingConnection(parameters)
        try:
            yield LogQueue(connection.channel())
        finally:
            if connection.is_open:
                connection.close()
    except (AMQPError, OSError):  # OSError: ime ali omrežje (npr. ustavljen zabojnik rabbitmq)
        raise ApiError(503, "BROKER_UNAVAILABLE", "Message broker is not reachable.") from None
