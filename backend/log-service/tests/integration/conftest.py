"""Integracijski testi: prava baza PostgreSQL in pravi RabbitMQ v zabojnikih (Testcontainers).

Broker dobi exchange, vrsto in uporabnika za branje enako kot v Compose (infra/rabbitmq).
Sporočila objavi test sam po pogodbi (docs/03 §12.1), kot jih bodo objavljale komponente.
"""

import pika
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, make_url, text
from testcontainers.community.postgres import PostgresContainer
from testcontainers.community.rabbitmq import RabbitMqContainer

TOKEN = "log-token"
AUTH = {"X-Service-Token": TOKEN}
EXCHANGE = "vending.logs"
QUEUE = "vending.logs.q"
CONSUMER = ("log_consumer", "consumer-password")


@pytest.fixture(scope="session")
def database_url():
    """Povezava lastnika sheme (z njo tečejo migracije)."""
    with PostgresContainer("postgres:17-alpine", driver="psycopg") as postgres:
        yield postgres.get_connection_url()


@pytest.fixture(scope="session")
def owner_engine(database_url):
    engine = create_engine(database_url)
    yield engine
    engine.dispose()


@pytest.fixture(scope="session")
def rabbitmq():
    with RabbitMqContainer("rabbitmq:4.3.8-management-alpine") as container:
        # uporabnik log-service sme samo brati vrsto (enako kot v infra/rabbitmq/entrypoint.sh)
        read_only = ["^$", "^$", "^vending\\.logs\\.q$"]  # configure, write, read
        container.exec(["rabbitmqctl", "add_user", *CONSUMER])
        container.exec(["rabbitmqctl", "set_permissions", "-p", "/", CONSUMER[0], *read_only])
        channel = publisher_channel(container)
        channel.exchange_declare(EXCHANGE, exchange_type="topic", durable=True)
        channel.queue_declare(QUEUE, durable=True)
        channel.queue_bind(QUEUE, EXCHANGE, routing_key="logs.#")
        channel.connection.close()
        yield container


def publisher_channel(container):
    """Kanal s privzetim uporabnikom (guest), ki objavlja in pregleduje vrsto."""
    return pika.BlockingConnection(container.get_connection_params()).channel()


@pytest.fixture
def broker(rabbitmq):
    """Kanal za objavo; vrsta je pred vsakim testom prazna."""
    channel = publisher_channel(rabbitmq)
    channel.confirm_delivery()  # objava počaka, da je sporočilo v vrsti
    channel.queue_purge(QUEUE)
    yield channel
    channel.connection.close()


@pytest.fixture(scope="session")
def client(database_url, rabbitmq):
    """Prava aplikacija; ob zagonu (with) se izvedejo migracije."""
    mp = pytest.MonkeyPatch()
    app_url = make_url(database_url).set(username="log_app", password="app-password")
    mp.setenv("DATABASE_URL", app_url.render_as_string(hide_password=False))
    mp.setenv("MIGRATION_DATABASE_URL", database_url)
    mp.setenv("LOG_SERVICE_TOKEN", TOKEN)
    mp.setenv("RABBITMQ_HOST", rabbitmq.get_container_host_ip())
    mp.setenv("RABBITMQ_PORT", str(rabbitmq.get_exposed_port(5672)))
    mp.setenv("RABBITMQ_LOG_CONSUMER_USER", CONSUMER[0])
    mp.setenv("RABBITMQ_LOG_CONSUMER_PASSWORD", CONSUMER[1])
    from app.main import app

    with TestClient(app) as test_client:
        yield test_client
    mp.undo()


@pytest.fixture(autouse=True)
def empty_table(client, owner_engine):
    """Vsak test začne s prazno tabelo."""
    yield
    client.app.dependency_overrides.clear()
    with owner_engine.begin() as connection:
        connection.execute(text("TRUNCATE log_entry"))
