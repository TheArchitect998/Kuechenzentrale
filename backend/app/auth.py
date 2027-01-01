import hashlib
import os
import secrets
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import Account, LoginSession

COOKIE_NAME = "kuechenzentrale_session"
SESSION_HOURS = 12
hasher = PasswordHasher()
DUMMY_HASH = hasher.hash(secrets.token_urlsafe(32))


def auth_enabled() -> bool:
    value = os.getenv("AUTH_ENABLED", "false").lower()
    if value not in ("true", "false"):
        raise RuntimeError("AUTH_ENABLED muss true oder false sein.")
    return value == "true"


def secure_cookies() -> bool:
    value = os.getenv("AUTH_SECURE_COOKIE", "false").lower()
    if value not in ("true", "false"):
        raise RuntimeError("AUTH_SECURE_COOKIE muss true oder false sein.")
    return value == "true"


def normalize_username(username: str) -> str:
    return username.strip().casefold()


def password_hash(password: str) -> str:
    if not 12 <= len(password) <= 256:
        raise ValueError("Das Passwort muss zwischen 12 und 256 Zeichen lang sein.")
    return hasher.hash(password)


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        return hasher.verify(stored_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def current_account(request: Request, db: Session = Depends(get_db)) -> Account | None:
    if not auth_enabled():
        return None
    token = request.cookies.get(COOKIE_NAME, "")
    if not token.isascii() or len(token) != 43:
        return None
    session = db.get(LoginSession, token_hash(token))
    if session is None or session.expires_at.replace(tzinfo=UTC) <= datetime.now(UTC):
        return None
    return db.get(Account, session.account_id)


def require_household(account: Account | None = Depends(current_account)) -> int:
    if not auth_enabled():
        return 1
    if account is None:
        raise HTTPException(status_code=401, detail="Bitte melde dich an.")
    if account.is_admin or account.household_id is None:
        raise HTTPException(status_code=403, detail="Bitte melde dich mit einem Haushaltskonto an.")
    return account.household_id


def require_admin(account: Account | None = Depends(current_account)) -> Account:
    if auth_enabled() and account is None:
        raise HTTPException(status_code=401, detail="Bitte melde dich an.")
    if not auth_enabled() or not account.is_admin:
        raise HTTPException(status_code=403, detail="Administratorkonto erforderlich.")
    return account


def create_session(response: Response, db: Session, account: Account) -> None:
    token = secrets.token_urlsafe(32)
    db.add(
        LoginSession(
            token_hash=token_hash(token),
            account_id=account.id,
            expires_at=datetime.now(UTC) + timedelta(hours=SESSION_HOURS),
        )
    )
    db.commit()
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_HOURS * 3600,
        httponly=True,
        secure=secure_cookies(),
        samesite="strict",
        path="/",
    )
