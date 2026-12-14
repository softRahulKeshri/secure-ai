"""App settings, read once from environment variables and the .env file."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "AI Dome"
    app_version: str = "0.1.0"
    environment: Literal["development", "production"] = "development"
    frontend_dir: Path = Path("frontend/dist")  # the built React app; skipped if it is not there
    log_level: Literal["DEBUG", "INFO", "WARNING", "ERROR"] = "INFO"

    # No default on purpose: the app must not start without a database address
    database_url: str

    # Login tokens. Make a secret with: openssl rand -hex 32
    jwt_secret: SecretStr = Field(min_length=32)
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = Field(default=15, ge=5, le=1440)
    refresh_token_days: int = Field(default=7, ge=1, le=90)

    # OTP sign-up: only these emails / @domains may sign up (comma-separated)
    signup_allowed: str = ""
    otp_ttl_minutes: int = 10
    otp_max_attempts: int = 5
    otp_resend_seconds: int = 60
    otp_daily_limit: int = 10

    # Chat
    chat_history_turns: int = Field(default=3, ge=0, le=10)  # earlier Q&A pairs sent as context

    # AI models. Without a Gemini key (development), a stand-in answers for Gemini.
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = "gemini-3.8-flash"
    gemini_max_output_tokens: int = Field(default=2000, ge=100, le=8000)
    gemini_timeout_seconds: float = Field(default=30, ge=5, le=120)
    small_model_enabled: bool = True  # false: everything goes to Gemini
    small_model_id: str = "HuggingFaceTB/SmolLM2-360M-Instruct"
    small_model_max_new_tokens: int = Field(default=200, ge=20, le=1000)

    # Rate limits (false only for local experiments)
    rate_limit_enabled: bool = True
    chat_per_minute: int = Field(default=10, ge=1)
    chat_per_day: int = Field(default=200, ge=1)
    chat_blocked_per_hour: int = Field(default=5, ge=1)  # blocked attacks: then a 1-hour pause
    login_per_ip: int = Field(default=30, ge=1)          # per 15 minutes, all emails from one address
    login_per_account: int = Field(default=5, ge=1)      # per 15 minutes, one email from one address
    signup_per_ip: int = Field(default=10, ge=1)         # per hour, sign-up requests and verifies

    # Email: "console" prints emails to the log (development), "smtp" really sends them
    email_backend: Literal["console", "smtp"] = "console"
    smtp_host: str = "smtp.gmail.com"
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: SecretStr = SecretStr("")
    email_from: str = ""

    # True only behind Google's front end (Cloud Run): then the caller's address is the last entry of
    # X-Forwarded-For, the one Google added. Never true without a proxy: the caller could fake the header.
    trust_proxy: bool = False

    @model_validator(mode="after")
    def check_production_settings(self) -> "Settings":
        if self.environment == "production" and self.email_backend != "smtp":
            raise ValueError("In production, EMAIL_BACKEND must be smtp (codes must not go to logs).")
        if self.environment == "production" and not self.gemini_api_key.get_secret_value():
            raise ValueError("In production, GEMINI_API_KEY is required.")
        if self.environment == "production" and not self.signup_allowed.strip():
            raise ValueError("In production, SIGNUP_ALLOWED is required (empty means nobody can sign up).")
        if self.environment == "production" and not self.email_from.strip():
            raise ValueError("In production, EMAIL_FROM is required, e.g. AI Dome <name@gmail.com>.")
        if self.email_backend == "smtp" and not (self.smtp_username and self.smtp_password.get_secret_value()):
            raise ValueError("EMAIL_BACKEND=smtp needs SMTP_USERNAME and SMTP_PASSWORD.")
        return self    

    def is_signup_allowed(self, email: str) -> bool:
        """True if the email, or its @domain, is on the invite list."""
        allowed = {item.strip().lower() for item in self.signup_allowed.split(",") if item.strip()}
        email = email.lower()
        return email in allowed or ("@" + email.split("@")[-1]) in allowed


@lru_cache
def get_settings() -> Settings:
    """Build the settings once and reuse them everywhere."""
    return Settings()