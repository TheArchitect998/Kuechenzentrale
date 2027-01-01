from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, sessionmaker

from app.db.base import Base
from app.db.session import get_db
from app.main import APP_VERSION, app


@pytest.fixture
def client(tmp_path: Path) -> Iterator[TestClient]:
    engine = create_engine(
        f"sqlite:///{tmp_path / 'health.db'}",
        connect_args={"check_same_thread": False},
    )
    Base.metadata.create_all(engine)
    test_session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        db = test_session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.pop(get_db, None)
    engine.dispose()


def test_health_endpoint_returns_ok(client: TestClient) -> None:
    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": APP_VERSION}
    assert app.openapi()["info"]["version"] == APP_VERSION


def test_app_version_comes_from_version_file() -> None:
    version_file = Path(__file__).resolve().parents[2] / "VERSION"

    assert APP_VERSION == version_file.read_text(encoding="utf-8").strip()


def test_health_endpoint_reports_database_failure(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def unavailable(self, statement, *args, **kwargs):
        raise OperationalError(statement, {}, RuntimeError("offline"))

    monkeypatch.setattr(Session, "execute", unavailable)
    response = client.get("/api/health")

    assert response.status_code == 503
    assert response.json()["detail"] == "Die Datenbank ist nicht erreichbar."


def test_unknown_api_route_returns_not_found(client: TestClient) -> None:
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
