from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.live_learning_routes import router as live_learning_router
from app.api.routes import router as api_router
from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, init_db
from app.seed.seed_data import seed_database

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize database schema and optionally seed baseline data on startup."""
    settings = get_settings()
    logger.info("Starting %s (%s)", settings.APP_NAME, settings.ENVIRONMENT)
    await init_db()
    if settings.AUTO_SEED_ON_STARTUP:
        async with AsyncSessionLocal() as session:
            counts = await seed_database(session, reset=False, sync_hindsight=True)
            logger.info("Startup seed verified: %s", counts)
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "PartDNA AI — Persistent Experiential Memory for Industrial Spare-Part Substitution "
            "(FastAPI + Azure PostgreSQL + Hindsight + Groq)"
        ),
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(api_router)
    app.include_router(live_learning_router)
    return app


app = create_app()

