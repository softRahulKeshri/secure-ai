"""Command-line tasks. Create the first admin with:  python -m app.cli create-admin"""

import argparse
import getpass
import sys

from app.core.errors import AppError
from app.db.session import SessionLocal
from app.models import UserRole
from app.services import user_service


def create_admin() -> None:
    email = input("Admin email: ").strip()
    full_name = input("Full name: ").strip()
    password = getpass.getpass("Password (min 12 characters, hidden): ")
    if len(password) < 12:
        sys.exit("Password must be at least 12 characters.")
    if password != getpass.getpass("Repeat password: "):
        sys.exit("Passwords do not match.")
    with SessionLocal() as db:
        try:
            user, _ = user_service.create_user(db, email, full_name, UserRole.ADMIN, password=password)
        except AppError as error:
            sys.exit(error.message)
    print(f"Admin created: {user.email} (id {user.id})")


def main() -> None:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    parser.add_argument("command", choices=["create-admin"])
    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin()


if __name__ == "__main__":
    main()