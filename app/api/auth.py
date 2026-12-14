"""Sign-up, login, refresh, logout, who am I, and change password."""

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Cookie, Depends, Response, status
from fastapi.security import OAuth2PasswordRequestForm

from app.api.deps import ClientIp, DbSession, LoggedInUser
from app.core.config import get_settings
from app.core.errors import AppError
from app.models import User
from app.schemas.auth import (
    ChangePasswordRequest,
    SignupCodeRequest,
    SignupCodeResponse,
    SignupVerifyRequest,
    TokenResponse,
)
from app.schemas.user import UserOut
from app.services import rate_limit_service as limits
from app.services import signup_service, token_service, user_service

router = APIRouter(prefix="/auth", tags=["auth"])

# The refresh token lives in this cookie. HttpOnly: page scripts can't read it, so an XSS bug can't
# steal it. SameSite=Strict: other sites can't make the browser send it. The path keeps it off every
# other request. Secure (HTTPS only) is on in production; local development runs on plain http.
REFRESH_COOKIE = "refresh_token"
COOKIE_PATH = "/api/auth"
RefreshCookie = Annotated[str | None, Cookie(alias=REFRESH_COOKIE)]


def _cookie_options() -> dict:
    return {"path": COOKIE_PATH, "httponly": True, "samesite": "strict",
            "secure": get_settings().environment == "production"}


def _token_response(response: Response, user: User, pair: token_service.TokenPair) -> TokenResponse:
    """Put the refresh token in the cookie and the access token in the body."""
    response.set_cookie(REFRESH_COOKIE, pair.refresh_token, max_age=pair.refresh_expires_in,
                        **_cookie_options())
    return TokenResponse(
        access_token=pair.access_token,
        expires_in=pair.expires_in,
        must_change_password=user.must_change_password,
    )


def _clear_cookie(response: Response) -> None:
    response.delete_cookie(REFRESH_COOKIE, **_cookie_options())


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
def verify_signup(body: SignupVerifyRequest, response: Response, db: DbSession,
                  ip: ClientIp) -> TokenResponse:
    """Step 2: send the code, your name and a password. Creates your account and logs you in."""
    limits.hit(db, limits.signup_ip(), ip)
    user = signup_service.verify_and_create(db, body.email, body.code, body.full_name, body.password)
    return _token_response(response, user, token_service.issue_tokens(db, user))


@router.post("/login", response_model=TokenResponse)
def login(form: Annotated[OAuth2PasswordRequestForm, Depends()], response: Response,
          db: DbSession, ip: ClientIp) -> TokenResponse:
    """Log in with email (in the "username" field) and password."""
    limits.hit(db, limits.login_ip(), ip)
    limits.hit(db, limits.login_account(), f"{ip}:{form.username.strip().lower()[:100]}")
    user = user_service.authenticate(db, form.username, form.password)
    return _token_response(response, user, token_service.issue_tokens(db, user))


@router.post("/refresh", response_model=TokenResponse)
def refresh(response: Response, db: DbSession, refresh_token: RefreshCookie = None) -> TokenResponse:
    """Swap the refresh cookie for a new access token and a new cookie. Each cookie value works once."""
    if not refresh_token:
        raise AppError(401, "not_logged_in", "Please log in again.")
    user, pair = token_service.rotate(db, refresh_token)
    return _token_response(response, user, pair)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(response: Response, db: DbSession, refresh_token: RefreshCookie = None) -> None:
    """End this login and remove the cookie. The access token dies on its own within minutes."""
    if refresh_token:
        token_service.revoke(db, refresh_token)
    _clear_cookie(response)


@router.get("/me", response_model=UserOut)
def me(user: LoggedInUser) -> UserOut:
    """Who am I? Works even before the first password change."""
    return UserOut.model_validate(user)


@router.post("/change-password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(body: ChangePasswordRequest, response: Response, user: LoggedInUser,
                    db: DbSession) -> None:
    """Change your own password. You're logged out everywhere; log in again."""
    user_service.change_password(db, user, body.current_password, body.new_password)
    _clear_cookie(response)