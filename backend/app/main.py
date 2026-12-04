from contextlib import asynccontextmanager
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address

from app.api.routes import auth, modules, overview, v2_orbital, v2_science
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.database.session import Base, SessionLocal, engine
from app.services.ai_registry import get_ai_registry
from app.services.seed import seed_initial_data

settings = get_settings()
logger = configure_logging(settings.DEBUG)
limiter = Limiter(key_func=get_remote_address, default_limits=["120/minute"])


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Initializing ASTRA AI database and AI pipelines")
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_initial_data(db)
    finally:
        db.close()
    # Warm up AI pipelines
    get_ai_registry()
    yield
    logger.info("Shutting down ASTRA AI backend")


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Unified Satellite Intelligence & Earth Observation Platform",
    lifespan=lifespan,
)

app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(status_code=429, content={"detail": "Rate limit exceeded. Please retry shortly."})


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": settings.APP_NAME, "version": settings.APP_VERSION}


app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
app.include_router(overview.router, prefix=settings.API_V1_PREFIX)
app.include_router(modules.router, prefix=settings.API_V1_PREFIX)
app.include_router(v2_orbital.router, prefix=settings.API_V1_PREFIX)
app.include_router(v2_science.router, prefix=settings.API_V1_PREFIX)
