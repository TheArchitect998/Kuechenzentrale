from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.meal_plan import router as meal_plan_router
from app.api.recipes import router as recipes_router
from app.api.shopping import router as shopping_router

app = FastAPI(title="Rezeptplaner", version="0.1.0")
static_dir = Path(__file__).parent / "static"

app.include_router(recipes_router)
app.include_router(meal_plan_router)
app.include_router(shopping_router)

if (static_dir / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=static_dir / "assets"), name="assets")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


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
