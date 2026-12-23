"""Inventory Service: zaloga v predalih avtomatov."""

from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api.v1 import stock
from app.core.config import SERVICE_NAME, jwt_secret, low_stock_worker_enabled
from app.core.database import run_migrations
from app.core.heartbeat import start_heartbeat
from app.core.setup import setup_core
from app.core.trace import setup_logging
from app.worker import start_alert_worker


@asynccontextmanager
async def lifespan(app: FastAPI):
    jwt_secret()  # brez veljavne JWT_SECRET se storitev ne zažene
    run_migrations()  # tabele ustvarijo samo migracije, ob vsakem zagonu
    stop = start_alert_worker() if low_stock_worker_enabled() else None
    stop_heartbeat = start_heartbeat(SERVICE_NAME)  # None, če ni nastavljenih monitorjev
    yield
    if stop:
        stop.set()
    if stop_heartbeat:
        stop_heartbeat.set()


setup_logging()

app = FastAPI(
    title="Inventory Service",
    version="1.0.0",
    description=(
        "Zaloga v predalih avtomatov (docs/03 §7). Poti imajo predpono `/v1`, gateway jih "
        "izpostavi kot `/api/v1/...`. Dovoljeni klicatelji so v `x-callers`. Statične poti "
        "(`movements`, `refill`, `refill-plan`, `expired`, `product/...`) so registrirane "
        "pred potmi z `{machine_id}`."
    ),
    servers=[{"url": "/", "description": "Service-relative; paths already include `/v1`."}],
    docs_url=None,  # storitev je dosegljiva samo znotraj Compose; specifikacija je /openapi.json
    redoc_url=None,
    lifespan=lifespan,
)
setup_core(app)
app.include_router(stock.router)
