"""Fixed lists of allowed values, shared by the tables and the API."""

from enum import StrEnum


class UserRole(StrEnum):
    EMPLOYEE = "employee"
    ADMIN = "admin"


class MessageStatus(StrEnum):
    ANSWERED = "answered"              # passed every check, the user saw the answer
    BLOCKED_INPUT = "blocked_input"    # the policy stopped the question
    BLOCKED_OUTPUT = "blocked_output"  # the output guard stopped the answer
    ERROR = "error"                    # a model or a check failed


class Severity(StrEnum):
    NONE = "none"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"