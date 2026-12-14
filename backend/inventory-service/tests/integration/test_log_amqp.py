"""Zapisi gredo v RabbitMQ (docs/03 §12.1); nedosegljiv broker ne upočasni zahtev (§12.3)."""

import json
import time
from uuid import UUID

import pika
import pytest
from app.core.trace import setup_logging
from testcontainers.community.rabbitmq import RabbitMqContainer
from tests.integration.helpers import OPERATOR


@pytest.fixture(scope="module")
def rabbitmq():
    with RabbitMqContainer("rabbitmq:4.3.8-management-alpine") as container:
        yield container.get_connection_params()


@pytest.fixture
def channel(rabbitmq):
    """Testna vrsta, vezana na vending.logs (kot vending.logs.q v Compose)."""
    connection = pika.BlockingConnection(rabbitmq)
    channel = connection.channel()
    channel.exchange_declare("vending.logs", "topic", durable=True)
    queue = channel.queue_declare("", exclusive=True).method.queue
    channel.queue_bind(queue, "vending.logs", "logs.#")
    yield channel, queue
    connection.close()


def logging_to(monkeypatch, host, port, user="guest", password="guest"):
    monkeypatch.setenv("LOG_AMQP_ENABLED", "true")
    monkeypatch.setenv("RABBITMQ_HOST", host)
    monkeypatch.setenv("RABBITMQ_PORT", str(port))
    monkeypatch.setenv("RABBITMQ_LOG_USER", user)
    monkeypatch.setenv("RABBITMQ_LOG_PASSWORD", password)
    setup_logging()


@pytest.fixture(autouse=True)
def stdout_only_after_test(monkeypatch):
    yield
    monkeypatch.undo()
    setup_logging()


def wait_for_access_record(channel, queue, correlation_id):
    """Počaka na zapis dostopa z danim correlationId (pošiljanje teče v ozadju)."""
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        method, properties, body = channel.basic_get(queue, auto_ack=True)
        if method is None:
            time.sleep(0.1)
            continue
        entry = json.loads(body)
        if entry["correlationId"] == correlation_id and entry["logger"] == "app.request":
            return method, properties, entry
    raise AssertionError("record did not arrive")


def test_request_record_is_published(client, rabbitmq, channel, monkeypatch):
    logging_to(monkeypatch, rabbitmq.host, rabbitmq.port)

    client.get("/v1/inventory/refill-plan", headers=OPERATOR | {"X-Trace-Id": "abc"})

    method, properties, entry = wait_for_access_record(*channel, "abc")
    assert entry["service"] == "inventory-service"
    assert entry["method"] == "GET"
    assert entry["url"] == "http://testserver/v1/inventory/refill-plan"
    assert entry["message"].startswith("GET /v1/inventory/refill-plan -> 200")
    assert method.routing_key == "logs.inventory-service.info"
    assert properties.correlation_id == "abc"
    assert properties.app_id == "inventory-service"
    assert properties.content_type == "application/json"
    assert properties.delivery_mode == 2
    UUID(properties.message_id)


def test_unreachable_broker_does_not_slow_requests(client, monkeypatch):
    logging_to(monkeypatch, "192.0.2.1", 5672)  # TEST-NET: naslov, ki ne odgovori

    start = time.monotonic()
    for _ in range(5):
        assert client.get("/v1/inventory/refill-plan", headers=OPERATOR).status_code == 200
    assert client.get("/health/ready").status_code == 200
    assert time.monotonic() - start < 2
