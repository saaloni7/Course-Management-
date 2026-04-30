import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__
from app.api.routes import api_router
from app.config.database import AsyncSessionLocal
from app.config.settings import settings
from app.core.enums import UserRole
from app.core.security import hash_password
from app.middleware import RequestLoggingMiddleware, register_exception_handlers
from app.repositories.user_repository import UserRepository

logging.basicConfig(
    level=logging.INFO if not settings.DEBUG else logging.DEBUG,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version=__version__,
        debug=settings.DEBUG,
        docs_url="/docs",
        redoc_url="/redoc",
        openapi_url="/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Request-ID", "X-Response-Time-ms"],
    )
    app.add_middleware(RequestLoggingMiddleware)

    register_exception_handlers(app)
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @app.get("/health", tags=["meta"])
    async def health() -> dict:
        return {"status": "ok", "version": __version__, "env": settings.APP_ENV}

    @app.on_event("startup")
    async def _bootstrap_admin() -> None:
        async with AsyncSessionLocal() as session:
            repo = UserRepository(session)
            existing = await repo.get_by_email(settings.INITIAL_ADMIN_EMAIL)
            if existing:
                logger.info("Initial admin already exists; skipping bootstrap")
                return
            await repo.create(
                email=settings.INITIAL_ADMIN_EMAIL.lower(),
                hashed_password=hash_password(settings.INITIAL_ADMIN_PASSWORD),
                first_name=settings.INITIAL_ADMIN_FIRST_NAME,
                last_name=settings.INITIAL_ADMIN_LAST_NAME,
                role=UserRole.ADMIN,
                is_active=True,
                is_verified=True,
            )
            await session.commit()
            logger.info("Bootstrapped initial admin: %s", settings.INITIAL_ADMIN_EMAIL)

    return app


app = create_app()
