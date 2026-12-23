"""Log Service: prenos dnevniških zapisov iz RabbitMQ v lastno bazo, iskanje in brisanje."""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import logs
from app.core.config import log_service_token
from app.core.database import run_migrations
from app.core.heartbeat import start_heartbeat
from app.core.setup import setup_core
from app.core.trace import setup_logging


@asynccontextmanager
async def lifespan(app: FastAPI):
    log_service_token()  # brez LOG_SERVICE_TOKEN se storitev ne zažene
    run_migrations()  # tabelo ustvarijo samo migracije, ob vsakem zagonu
    stop_heartbeat = start_heartbeat("log-service")  # None, če ni nastavljenih monitorjev
    yield
    if stop_heartbeat:
        stop_heartbeat.set()


# Log-service beleži samo na stdout: v RabbitMQ bi vsak uvoz ustvaril nove zapise v vrsti,
# ki jo sam bere.
setup_logging()
logging.getLogger("pika").setLevel(logging.WARNING)  # pika na INFO izpiše vsako povezavo

app = FastAPI(
    title="Log Service",
    version="1.0.0",
    description=(
        "Dnevniški zapisi vseh komponent (docs/03 §12.5): prenos iz RabbitMQ v bazo, iskanje "
        "po obdobju in brisanje. Poti so brez `/v1`, ker jih predpisuje naloga. Vsak klic "
        "zahteva `X-Service-Token`."
    ),
    servers=[{"url": "/", "description": "Service-relative."}],
    docs_url=None,  # na gostitelju samo 127.0.0.1:8090; specifikacija je /openapi.json
    redoc_url=None,
    lifespan=lifespan,
)
setup_core(app)
app.include_router(logs.router)
