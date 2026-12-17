import ssl
from typing import AsyncGenerator, Dict, Any
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import get_settings


class Base(DeclarativeBase):
    """Base declarative class for all SQLAlchemy ORM models."""


def _prepare_database_url_and_args(raw_url: str) -> tuple[str, Dict[str, Any]]:
    """
    Normalize DATABASE_URL for asyncpg + Azure Database for PostgreSQL.

    asyncpg does not accept `sslmode=require` as a URL query parameter directly;
    instead it expects `ssl="require"` or an SSLContext in `connect_args`.
    This helper strips `sslmode` / `ssl` from the query string when using asyncpg
    and configures `connect_args={"ssl": ...}` appropriately.
    """
    connect_args: Dict[str, Any] = {}

    if raw_url.startswith("postgresql+asyncpg://"):
        parsed = urlparse(raw_url)
        query_params = parse_qs(parsed.query)
        ssl_mode = (
            query_params.pop("sslmode", [None])[0]
            or query_params.pop("ssl", [None])[0]
        )
        host = (parsed.hostname or "").lower()
        if (ssl_mode and ssl_mode.lower() in {"require", "verify-ca", "verify-full"}) or (
            "azure.com" in host and ssl_mode != "disable"
        ):
            ssl_ctx = ssl.create_default_context()
            if not ssl_mode or ssl_mode.lower() == "require":
                # Azure Flexible Server uses standard TLS; require encrypted transport
                ssl_ctx.check_hostname = False
                ssl_ctx.verify_mode = ssl.CERT_NONE
            connect_args["ssl"] = ssl_ctx

        clean_query = urlencode(query_params, doseq=True)
        normalized_url = urlunparse(parsed._replace(query=clean_query))
        return normalized_url, connect_args

    return raw_url, connect_args


settings = get_settings()
_db_url, _connect_args = _prepare_database_url_and_args(settings.DATABASE_URL)

engine_kwargs: Dict[str, Any] = {
    "echo": settings.DEBUG,
    "pool_pre_ping": True,
}
if _connect_args:
    engine_kwargs["connect_args"] = _connect_args

engine: AsyncEngine = create_async_engine(_db_url, **engine_kwargs)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
    autocommit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency yielding an async database session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db() -> None:
    """Create database tables if they do not yet exist."""
    # Import models so metadata is populated before create_all
    from app.models import db_models  # noqa: F401
    from app.models import live_learning_models  # noqa: F401

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if conn.dialect.name == "postgresql":
            try:
                await conn.exec_driver_sql(
                    "ALTER TABLE live_experiment_assessments "
                    "ALTER COLUMN condition TYPE VARCHAR(200)"
                )
            except Exception:
                # Non-fatal if column is already altered or role lacks DDL ALTER rights
                pass

