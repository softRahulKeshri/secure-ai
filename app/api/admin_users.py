"""Admin only: manage employees."""

from fastapi import APIRouter, status

from app.api.deps import AdminUser, DbSession
from app.schemas.user import (
    PasswordResetResponse,
    UserCreate,
    UserCreatedResponse,
    UserListResponse,
    UserOut,
    UserUpdate,
)
from app.services import user_service

router = APIRouter(prefix="/admin/users", tags=["admin: users"])


@router.get("", response_model=UserListResponse)
def list_users(admin: AdminUser, db: DbSession) -> UserListResponse:
    return UserListResponse(users=[UserOut.model_validate(u) for u in user_service.list_users(db)])


@router.post("", response_model=UserCreatedResponse, status_code=status.HTTP_201_CREATED)
def create_user(body: UserCreate, admin: AdminUser, db: DbSession) -> UserCreatedResponse:
    """Add an employee. The temporary password is shown only in this response."""
    user, temporary = user_service.create_user(db, body.email, body.full_name, body.role)
    return UserCreatedResponse(user=UserOut.model_validate(user), temporary_password=temporary)


@router.patch("/{user_id}", response_model=UserOut)
def update_user(user_id: int, body: UserUpdate, admin: AdminUser, db: DbSession) -> UserOut:
    """Rename, change role, or disable / enable a user."""
    user = user_service.get_user_or_404(db, user_id)
    user = user_service.update_user(db, admin, user, body.full_name, body.role, body.is_active)
    return UserOut.model_validate(user)


@router.post("/{user_id}/reset-password", response_model=PasswordResetResponse)
def reset_password(user_id: int, admin: AdminUser, db: DbSession) -> PasswordResetResponse:
    """Give a user a new temporary password (they must change it at next login)."""
    user = user_service.get_user_or_404(db, user_id)
    return PasswordResetResponse(temporary_password=user_service.reset_password(db, user))