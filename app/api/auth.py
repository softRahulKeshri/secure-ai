"""Sign-up, login, refresh, logout, who am I, and change password."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import ClientIp, DbSession, LoggedInUser
from app.core.config import get_settings
from app.models import User
from app.schemas.auth import (
    ChangePasswordRequest,
    RefreshRequest,
    SignupCodeRequest,
    SignupCodeResponse,
    SignupVerifyRequest,
    TokenResponse,
)
from app.schemas.user import UserOut
from app.services import rate_limit_service as limits
from app.services import signup_service, token_service, user_service

router = APIRouter(prefix="/auth", tags=["auth"])


def _token_response(user: User, pair: token_service.TokenPair) -> TokenResponse:
    return TokenResponse(
        access_token=pair.access_token,
        expires_in=pair.expires_in,
        refresh_token=pair.refresh_token,
        refresh_expires_in=pair.refresh_expires_in,
        must_change_password=user.must_change_password,
    )


@router.post("/signup/request-code", response_model=SignupCodeResponse,
             status_code=status.HTTP_202_ACCEPTED)
def request_signup_code(body: SignupCodeRequest, background: BackgroundTasks,
                        db: DbSession, ip: ClientIp) -> SignupCodeResponse:
    """Step 1: email me a 6-digit code. The reply is the same whether or not you're invited."""
    limits.hit(db, limits.signup_ip(), ip)
    result = signup_service.request_code(db, body.email)
    if result is not None:
        background.add_task(signup_service.send_code_email, *result)  # sent after we reply
    return SignupCodeResponse(
        message="If this email can sign up, a 6-digit code is on its way.",
        resend_after_seconds=get_settings().otp_resend_seconds,
    )


@router.post("/signup/verify", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def verify_signup(body: SignupVerifyRequest, db: DbSession, ip: ClientIp) -> TokenResponse:
    """Step 2: send the code, your name and a password. Creates your account and logs you in."""
    limits.hit(db, limits.signup_ip(), ip)
    user = signup_service.verify_and_create(db, body.email, body.code, body.full_name, body.password)
    return _token_response(user, token_service.issue_tokens(db, user))


@router.post("/login", response_model=TokenResponse)
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], db: DbSession,
          ip: ClientIp) -> TokenResponse:
    """Log in with email (in the "username" field) and password."""
    limits.hit(db, limits.login_ip(), ip)
    limits.hit(db, limits.login_account(), f"{ip}:{form.username.strip().lower()[:100]}")
    user = user_service.authenticate(db, form.username, form.password)
    return _token_response(user, token_service.issue_tokens(db, user))


@router.post("/refresh", response_model=TokenResponse)
def refresh(body: RefreshRequest, db: DbSession) -> TokenResponse:
    """Swap your refresh token for a new pair. Each refresh token works once."""
    user, pair = token_service.rotate(db, body.refresh_token)
    return _token_response(user, pair)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(body: RefreshRequest, db: DbSession) -> None:
    """End this login. The access token dies on its own within minutes."""
    token_service.revoke(db, body.refresh_token)


@router.get("/me", response_model=UserOut)
def me(user: LoggedInUser) -> UserOut:
    """Who am I? Works even before the first password change."""
    return UserOut.model_validate(user)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(body: ChangePasswordRequest, user: LoggedInUser, db: DbSession) -> None:
    """Change your own password. You're logged out everywhere; log in again."""
    user_service.change_password(db, user, body.current_password, body.new_password)