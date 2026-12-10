# Backend

The FastAPI application serves the API and the built frontend from one process.
The database URL is configured with `DATABASE_URL`; Compose points it to the
persistent `/app/data/app.db` file. Apply migrations with `alembic upgrade head`
before running the API locally with `uvicorn app.main:app --reload`.

Recipe updates use optimistic concurrency: send the current `version` returned
by the API with each `PUT /api/recipes/{id}` request. A stale version returns
HTTP 409 rather than overwriting a newer edit.
