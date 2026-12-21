"""Status monitor (Nejc): heartbeati vseh komponent v lastni bazi in stanje storitev."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy.orm import Session

from app.api import heartbeats
from app.core.clock import utc_now
from app.core.config import heartbeat_api_key
from app.core.database import get_engine, run_migrations
from app.core.setup import setup_core
from app.core.trace import setup_logging


@asynccontextmanager
async def lifespan(app: FastAPI):
    heartbeat_api_key()  # brez HEARTBEAT_API_KEY se monitor ne zažene
    run_migrations()  # tabelo ustvari migracija ob vsakem zagonu
    with Session(get_engine()) as session:
        heartbeats.retention.run_if_due(session, utc_now())  # stara zgodovina
    yield


setup_logging()

app = FastAPI(
    title="Status Monitor (Nejc)",
    version="1.0.0",
    description=(
        "Heartbeat / status monitor. Components of the Vending System report that they work "
        "(`POST /heartbeats`); the monitor stores the reports in its own PostgreSQL database "
        "and shows what works. Contract: docs/03 section 13, the same for all three monitors. "
        "A service is `DOWN` if it never reported, its last heartbeat is older than "
        "`pragSekund` or it reported `DOWN`. `POST /heartbeats` needs `X-Heartbeat-Key` "
        "(the **Authorize** button)."
    ),
    servers=[{"url": "/", "description": "Same host as this document."}],
    docs_url="/docs",
    openapi_url="/openapi.json",
    redoc_url=None,
    lifespan=lifespan,
)
setup_core(app)
app.include_router(heartbeats.router)
