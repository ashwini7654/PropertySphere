import uuid
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse

from app.config import settings
from app.routers.analytics import get_repository, router as analytics_router
from app.routers.search import router as search_router
from app.schemas import ErrorDetail, ErrorResponse, HealthResponse, ReadyResponse


def create_app() -> FastAPI:
    app = FastAPI(
        title="PropertySphere Property Intelligence",
        version="0.1.0",
        description="Property analytics, valuation indicators, and geospatial search service.",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_id_middleware(request: Request, call_next):
        request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-Id"] = request_id
        return response

    @app.exception_handler(HTTPException)
    async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
        request_id = getattr(request.state, "request_id", None)
        code = "NOT_FOUND" if exc.status_code == 404 else "HTTP_ERROR"
        body = ErrorResponse(
            error=ErrorDetail(code=code, message=str(exc.detail), request_id=request_id)
        )
        return JSONResponse(status_code=exc.status_code, content=body.model_dump())

    @app.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, _exc: Exception) -> JSONResponse:
        request_id = getattr(request.state, "request_id", None)
        body = ErrorResponse(
            error=ErrorDetail(
                code="INTERNAL_ERROR",
                message="An unexpected error occurred",
                request_id=request_id,
            )
        )
        return JSONResponse(status_code=500, content=body.model_dump())

    @app.get("/health", response_model=HealthResponse, tags=["health"])
    def health() -> HealthResponse:
        return HealthResponse(status="ok", service="propertysphere-intel")

    @app.get("/ready", response_model=ReadyResponse, tags=["health"])
    def ready() -> ReadyResponse:
        repo = get_repository()
        mode = "postgres" if repo.is_postgres_ready() else "synthetic"
        return ReadyResponse(status="ready", mode=mode)

    @app.get("/metrics", response_class=PlainTextResponse, tags=["health"])
    def metrics() -> str:
        repo = get_repository()
        mode = "postgres" if repo.is_postgres_ready() else "synthetic"
        return (
            "# HELP propertysphere_intel_up Whether PropertySphere Intel service is up\n"
            "# TYPE propertysphere_intel_up gauge\n"
            "propertysphere_intel_up 1\n"
            "# HELP propertysphere_intel_mode Active repository mode\n"
            "# TYPE propertysphere_intel_mode gauge\n"
            f'propertysphere_intel_mode{{mode="{mode}"}} 1\n'
        )

    app.include_router(analytics_router)
    app.include_router(search_router)

    return app


app = create_app()
