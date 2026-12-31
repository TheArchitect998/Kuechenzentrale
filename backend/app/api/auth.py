from datetime import UTC, datetime, timedelta
from math import ceil
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.auth import (
    COOKIE_NAME,
    DUMMY_HASH,
    auth_enabled,
    create_session,
    current_account,
    normalize_username,
    password_hash,
    require_admin,
    token_hash,
    verify_password,
)
from app.db.session import get_db
from app.models import Account, Household, LoginSession, LoginThrottle

router = APIRouter(prefix="/api/auth", tags=["authentication"])


class Credentials(BaseModel):
    username: Annotated[str, Field(min_length=1, max_length=100)]
    password: Annotated[str, Field(min_length=1, max_length=256)]


class HouseholdCreate(BaseModel):
    name: Annotated[str, Field(min_length=1, max_length=100)]
    username: Annotated[str, Field(min_length=1, max_length=100)]
    password: Annotated[str, Field(min_length=12, max_length=256)]


@router.get("/session")
def session(
    request: Request,
    account: Account | None = Depends(current_account),
    db: Session = Depends(get_db),
):
    enabled = auth_enabled()
    household_name = None
    expires_in = None
    if account is not None:
        login_session = db.get(LoginSession, token_hash(request.cookies[COOKIE_NAME]))
        remaining = login_session.expires_at.replace(tzinfo=UTC) - datetime.now(UTC)
        expires_in = max(1, ceil(remaining.total_seconds()))
        if account.household_id is not None:
            household_name = db.get(Household, account.household_id).name
    if not enabled:
        role = "household"
    elif account is not None:
        role = "admin" if account.is_admin else "household"
    else:
        role = None
    return {
        "enabled": enabled,
        "authenticated": not enabled or account is not None,
        "role": role,
        "household_name": household_name,
        "expires_in": expires_in,
    }


@router.post("/login")
def login(data: Credentials, request: Request, response: Response, db: Session = Depends(get_db)):
    if not auth_enabled():
        raise HTTPException(status_code=404, detail="Die Anmeldung ist deaktiviert.")
    client = request.client.host if request.client else "unknown"
    throttle = db.get(LoginThrottle, client)
    now = datetime.now(UTC)
    if throttle and throttle.blocked_until and throttle.blocked_until.replace(tzinfo=UTC) > now:
        raise HTTPException(
            status_code=429, detail="Zu viele Anmeldeversuche. Bitte später erneut versuchen."
        )
    account = db.scalar(
        select(Account).where(Account.username == normalize_username(data.username))
    )
    valid = verify_password(data.password, account.password_hash if account else DUMMY_HASH)
    if not valid or account is None:
        if throttle is None:
            throttle = LoginThrottle(client=client, failures=0)
            db.add(throttle)
        throttle.failures += 1
        if throttle.failures >= 5:
            throttle.failures = 0
            throttle.blocked_until = now + timedelta(minutes=15)
        db.commit()
        raise HTTPException(status_code=401, detail="Benutzername oder Passwort ist falsch.")
    if throttle is not None:
        db.delete(throttle)
    db.execute(delete(LoginSession).where(LoginSession.expires_at <= now))
    create_session(response, db, account)
    return {"role": "admin" if account.is_admin else "household"}


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = request.cookies.get(COOKIE_NAME, "")
    if token.isascii() and len(token) == 43:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == token_hash(token)))
        db.commit()
    response.delete_cookie(COOKIE_NAME, path="/")


@router.get("/households")
def list_households(_admin: Account = Depends(require_admin), db: Session = Depends(get_db)):
    households = db.scalars(select(Household).order_by(Household.id)).all()
    accounts = {
        a.household_id: a for a in db.scalars(select(Account).where(Account.is_admin.is_(False)))
    }
    return [
        {
            "id": item.id,
            "name": item.name,
            "username": accounts[item.id].username if item.id in accounts else None,
        }
        for item in households
    ]


@router.post("/households", status_code=status.HTTP_201_CREATED)
def create_household(
    data: HouseholdCreate, _admin: Account = Depends(require_admin), db: Session = Depends(get_db)
):
    name = data.name.strip()
    username = normalize_username(data.username)
    if not name:
        raise HTTPException(status_code=422, detail="Haushaltsname darf nicht leer sein.")
    if not username or len(username) > 100:
        raise HTTPException(status_code=422, detail="Ungültiger Benutzername.")
    household = Household(name=name)
    hashed = password_hash(data.password)
    try:
        db.add(household)
        db.flush()
        db.add(
            Account(
                username=username,
                password_hash=hashed,
                is_admin=False,
                household_id=household.id,
            )
        )
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=409, detail="Haushalt oder Benutzername existiert bereits."
        ) from exc
    return {"id": household.id, "name": household.name, "username": username}


@router.put("/households/{household_id}/account")
def set_household_account(
    household_id: int,
    data: Credentials,
    _admin: Account = Depends(require_admin),
    db: Session = Depends(get_db),
):
    household = db.get(Household, household_id)
    if household is None:
        raise HTTPException(status_code=404, detail="Haushalt nicht gefunden.")
    username = normalize_username(data.username)
    if not username or len(username) > 100:
        raise HTTPException(status_code=422, detail="Ungültiger Benutzername.")
    try:
        hashed = password_hash(data.password)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    account = db.scalar(select(Account).where(Account.household_id == household_id))
    if account is None:
        account = Account(
            username=username, password_hash=hashed, is_admin=False, household_id=household_id
        )
        db.add(account)
    else:
        account.username = username
        account.password_hash = hashed
        db.execute(delete(LoginSession).where(LoginSession.account_id == account.id))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Benutzername existiert bereits.") from exc
    return {"id": household.id, "name": household.name, "username": username}
