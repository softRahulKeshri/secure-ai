"""Request and response shapes for login and passwords."""

from pydantic import BaseModel, EmailStr, Field


class TokenResponse(BaseModel):
    """The refresh token is not in here: it travels only in an HttpOnly cookie that page code can't read."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int          # seconds the access token lasts
    must_change_password: bool


class SignupCodeRequest(BaseModel):
    email: EmailStr


class SignupCodeResponse(BaseModel):
    message: str
    resend_after_seconds: int


class SignupVerifyRequest(BaseModel):
    email: EmailStr
    code: str = Field(pattern=r"^\d{6}$")  # exactly 6 digits
    full_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=12, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=12, max_length=128)