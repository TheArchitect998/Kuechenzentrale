from importlib.metadata import version as package_version
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.api.auth import router as auth_router
from app.api.meal_plan import router as meal_plan_router
from app.api.recipes import router as recipes_router
from app.api.shopping import router as shopping_router
from app.api.transfer import router as transfer_router
from app.auth import auth_enabled, require_household
from app.db.session import get_db

APP_VERSION = package_version("kuechenzentrale")
app = FastAPI(title="Küchenzentrale", version=APP_VERSION)
static_dir = Path(__file__).parent / "static"

app.include_router(auth_router)
app.include_router(recipes_router, dependencies=[Depends(require_household)])
app.include_router(meal_plan_router, dependencies=[Depends(require_household)])
app.include_router(shopping_router, dependencies=[Depends(require_household)])
app.include_router(transfer_router, dependencies=[Depends(require_household)])


@app.middleware("http")
async def require_same_origin_header(request: Request, call_next):
    if (
        auth_enabled()
        and request.url.path.startswith("/api/")
        and request.method not in ("GET", "HEAD", "OPTIONS")
        and request.headers.get("X-Kuechenzentrale") != "1"
    ):
        return JSONResponse(status_code=403, content={"detail": "Ungültige Anfrage."})
    response = await call_next(request)
    if auth_enabled() and request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


if (static_dir / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=static_dir / "assets"), name="assets")


@app.get("/api/health")
def health(db: Session = Depends(get_db)) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise HTTPException(
            status_code=503,
            detail="Die Datenbank ist nicht erreichbar.",
        ) from exc
    return {"status": "ok", "version": APP_VERSION}


@app.get("/")
def frontend() -> FileResponse:
    index = static_dir / "index.html"
    if not index.is_file():
        raise HTTPException(status_code=503, detail="Frontend build is not available")
    return FileResponse(index)


@app.get("/{full_path:path}")
def frontend_routes(full_path: str) -> FileResponse:
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(status_code=404, detail="Not Found")
    return frontend()
