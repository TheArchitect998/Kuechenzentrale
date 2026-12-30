import getpass
import sys

from sqlalchemy import select

from app.auth import normalize_username, password_hash
from app.db.session import SessionLocal
from app.models import Account


def create_admin() -> None:
    username = normalize_username(input("Administrator-Benutzername: "))
    if not username or len(username) > 100:
        raise ValueError("Ungültiger Benutzername.")
    password = getpass.getpass("Administrator-Passwort: ")
    if password != getpass.getpass("Passwort wiederholen: "):
        raise ValueError("Die Passwörter stimmen nicht überein.")
    hashed = password_hash(password)
    with SessionLocal() as db:
        if db.scalar(select(Account).where(Account.is_admin.is_(True))) is not None:
            raise ValueError("Ein Administratorkonto existiert bereits.")
        if db.scalar(select(Account).where(Account.username == username)) is not None:
            raise ValueError("Der Benutzername existiert bereits.")
        db.add(Account(username=username, password_hash=hashed, is_admin=True))
        db.commit()
    print("Administratorkonto erstellt.")


if __name__ == "__main__":
    if sys.argv[1:] != ["create-admin"]:
        raise SystemExit("Aufruf: python -m app.manage create-admin")
    try:
        create_admin()
    except ValueError as exc:
        raise SystemExit(str(exc)) from exc
