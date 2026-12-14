"""Send emails. "console" logs them (development); "smtp" sends them for real (Gmail)."""

import logging
import smtplib
from email.message import EmailMessage

from app.core.config import get_settings

logger = logging.getLogger(__name__)


def send_email(to: str, subject: str, body: str) -> None:
    """Runs in the background after the response is sent, so it never raises."""
    settings = get_settings()
    if settings.email_backend == "console":
        logger.warning("DEV EMAIL (not sent) to=%s subject=%r\n%s", to, subject, body)
        return
    message = EmailMessage()
    message["From"] = settings.email_from or settings.smtp_username
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
            smtp.starttls()  # encrypt the connection before sending the password
            smtp.login(settings.smtp_username, settings.smtp_password.get_secret_value())
            smtp.send_message(message)
        logger.info("Email sent to %s", to)
    except (smtplib.SMTPException, OSError):
        logger.exception("Could not send email to %s", to)