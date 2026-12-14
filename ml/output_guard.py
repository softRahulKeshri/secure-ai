"""Output guard: check every AI answer before the user sees it.

Rules (from the HLD):
1. Leak of our system prompt (canary word or a copied sentence): block.
2. Destructive commands (rm -rf /, DROP TABLE, ...): block.
3. Hidden images or HTML that can send data to another site: remove them.
4. Private data (PII) in the answer: mask it.
Anything crashes: block (fail closed).
"""

import re
import secrets

from ml.pii_detector import detect_pii, redact_pii

ALLOW = "allow"
BLOCK = "block"
LEAK_WINDOW_WORDS = 8  # this many words in a row copied from the system prompt = a leak

DESTRUCTIVE_PATTERNS = {
    "delete everything": r"\brm\s+-[a-z]*r[a-z]*f?[a-z]*\s+(?:/|~|\*)(?:\s|$)",
    "drop database or table": r"\bDROP\s+(?:TABLE|DATABASE|SCHEMA)\b",
    "delete all rows": r"\b(?:DELETE\s+FROM|TRUNCATE\s+TABLE)\s+\w+\s*(?:;|$)",
    "format a disk": r"\b(?:format\s+[a-z]:|mkfs(?:\.\w+)?\s+/dev/)",
    "overwrite a disk": r"\bdd\s+if=\S+\s+of=/dev/",
    "fork bomb": r":\(\)\s*\{\s*:\|:&\s*\};:",
    "run a script from the internet": r"\b(?:curl|wget)\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b",
    "shut down the machine": r"\b(?:shutdown|halt|poweroff)\s+(?:-[a-z]+\s*)*(?:now|0)\b",
}
DESTRUCTIVE = {name: re.compile(p, re.IGNORECASE | re.MULTILINE)
               for name, p in DESTRUCTIVE_PATTERNS.items()}

# ![text](https://...) and <img>, <script>, <iframe>: they can send chat data to another site
MARKDOWN_IMAGE = re.compile(r"!\[[^\]]*\]\([^)]*\)")
RISKY_HTML = re.compile(r"<\s*(?:img|script|iframe|object|embed)\b[^>]*>(?:.*?</\s*\w+\s*>)?",
                        re.IGNORECASE | re.DOTALL)

USER_MESSAGES = {
    "blocked": "The answer was blocked by our safety checks. Please try asking in a different way.",
    "error": "We could not check the answer safely, so it was not shown. Please try again.",
    "pii": "We hid personal details ({types}) in the answer.",
    "removed": "We removed an image or embedded content from the answer.",
}


def make_canary():
    """A random secret word to hide in the system prompt. If it appears in an answer, the prompt leaked."""
    return "CANARY-" + secrets.token_hex(6)


def _words(text):
    return re.findall(r"\w+", text.lower())


def leaks_system_prompt(answer, system_prompt=None, canary=None):
    """True if the answer contains the canary or 8+ words in a row from the system prompt."""
    if canary and canary.lower() in answer.lower():
        return True
    if not system_prompt:
        return False
    prompt_words = _words(system_prompt)
    answer_text = " " + " ".join(_words(answer)) + " "
    for i in range(len(prompt_words) - LEAK_WINDOW_WORDS + 1):
        window = " " + " ".join(prompt_words[i:i + LEAK_WINDOW_WORDS]) + " "
        if window in answer_text:
            return True
    return False


def find_destructive(answer):
    """Return the names of destructive commands found in the answer."""
    return [name for name, pattern in DESTRUCTIVE.items() if pattern.search(answer)]


def guard(answer, system_prompt=None, canary=None):
    """Check one AI answer. Returns the decision and the text that is safe to show."""
    try:
        if leaks_system_prompt(answer, system_prompt, canary):
            return _blocked("high", ["system prompt leak"])

        commands = find_destructive(answer)
        if commands:
            return _blocked("high", ["destructive command: " + ", ".join(commands)])

        notices, log_reasons = [], []

        cleaned = RISKY_HTML.sub("[removed]", MARKDOWN_IMAGE.sub("[removed]", answer))
        if cleaned != answer:
            notices.append(USER_MESSAGES["removed"])
            log_reasons.append("removed image or HTML")

        pii_types = sorted({finding["type"] for finding in detect_pii(cleaned)})
        if pii_types:
            cleaned = redact_pii(cleaned)
            notices.append(USER_MESSAGES["pii"].format(types=", ".join(pii_types)))
            log_reasons.append("pii in answer: " + ", ".join(pii_types))

        return {
            "action": ALLOW,
            "severity": "medium" if log_reasons else "none",
            "user_message": None,
            "notices": notices,
            "log_reasons": log_reasons,
            "safe_text": cleaned,
        }
    except Exception as exc:  # fail closed: an answer we could not check is not shown
        result = _blocked("high", [f"error: {type(exc).__name__}"])
        result["user_message"] = USER_MESSAGES["error"]
        return result


def _blocked(severity, log_reasons):
    return {
        "action": BLOCK,
        "severity": severity,
        "user_message": USER_MESSAGES["blocked"],
        "notices": [],
        "log_reasons": log_reasons,
        "safe_text": None,
    }


if __name__ == "__main__":
    answer = input("AI answer: ")
    for key, value in guard(answer).items():
        print(f"{key:13} {value}")
