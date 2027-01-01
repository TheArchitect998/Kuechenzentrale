# Backend

The FastAPI application serves the API and the built frontend from one process.
The database URL is configured with `DATABASE_URL`; Compose points it to the
persistent `/app/data/app.db` file. Apply migrations with `alembic upgrade head`
before running the API locally with `uvicorn app.main:app --reload`.

Recipe updates use optimistic concurrency: send the current `version` returned
by the API with each `PUT /api/recipes/{id}` request. A stale version returns
HTTP 409 rather than overwriting a newer edit.

`GET /api/meal-plan?week_start=YYYY-MM-DD` returns a Monday-based week.
`POST /api/meal-plan` creates entries; `PUT /api/meal-plan/{entry_id}` updates
them and `DELETE /api/meal-plan/{entry_id}` removes them. Ingredient amounts
are returned scaled to each entry's planned servings. Deleting a recipe
archives it; if it is planned, the API returns HTTP 409 until the caller
repeats the request with `confirm_planned=true`. Restore archived recipes with
`POST /api/recipes/{id}/restore`.

With `AUTH_ENABLED=true`, recipe, planning, shopping, and transfer endpoints
require a household session. The admin session is restricted to household
administration. State-changing API calls, including login and logout, must
send `X-Kuechenzentrale: 1`; session cookies are HTTP-only and same-site strict.
Use VPN access only and follow the setup instructions in
`docs/installation.md`. This does not enable public HTTPS exposure.
