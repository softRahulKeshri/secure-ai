"""Request and response shapes for users."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.enums import UserRole


class UserOut(BaseModel):
    """What the API shows about a user. No password hash, ever."""

    model_config = ConfigDict(from_attributes=True)  # can be built from a User row

    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    is_active: bool
    must_change_password: bool
    last_login_at: datetime | None
    created_at: datetime


class UserCreate(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=1, max_length=120)
    role: UserRole = UserRole.EMPLOYEE


class UserUpdate(BaseModel):
    """Every field is optional: send only what you want to change."""

    full_name: str | None = Field(default=None, min_length=1, max_length=120)
    role: UserRole | None = None
    is_active: bool | None = None


class UserCreatedResponse(BaseModel):
    user: UserOut
    temporary_password: str  # shown once; the admin passes it on


class PasswordResetResponse(BaseModel):
    temporary_password: str


class UserListResponse(BaseModel):
    users: list[UserOut]