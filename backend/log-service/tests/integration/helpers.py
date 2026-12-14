"""Objava sporočil po pogodbi (docs/03 §12.1) in pregled vrste."""

import json
from uuid import uuid4

import pika
from tests.integration.conftest import EXCHANGE, QUEUE


def log_message(**fields) -> dict:
    message = {
        "timestamp": "2026-12-15T16:26:04.797Z",
        "level": "INFO",
        "service": "sales-service",
        "logger": "si.vending.sales.sales.SaleService",
        "method": "POST",
        "url": "http://sales-service:8000/v1/sales",
        "correlationId": "trace-1",
        "message": "Prodaja zabelezena",
    }
    message |= fields
    message["line"] = f"{message['timestamp']} {message['level']} - {message['message']}"
    return message


def publish(channel, message: dict | bytes, message_id: str | None = None) -> str:
    """Objavi sporočilo na vending.logs; vrne message_id (AMQP lastnost)."""
    message_id = message_id or str(uuid4())
    body = message if isinstance(message, bytes) else json.dumps(message).encode()
    service = message.get("service", "unknown") if isinstance(message, dict) else "unknown"
    properties = pika.BasicProperties(
        message_id=message_id, content_type="application/json", delivery_mode=2
    )
    channel.basic_publish(EXCHANGE, f"logs.{service}.info", body, properties)
    return message_id


def queue_size(channel) -> int:
    return channel.queue_declare(QUEUE, passive=True).method.message_count
