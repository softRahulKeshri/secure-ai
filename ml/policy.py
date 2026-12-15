"""Security policy: the rule book that decides what happens to a message.

Order (mask first): PII masker -> injection detector -> decide().
- Injection score at or above the threshold: block. The message never reaches an AI model.
- PII alone never blocks: it is masked, the user gets a notice, and the masked text goes on.
- Anything crashes: block (fail closed).
"""

from ml.injection_detector import THRESHOLD, inspect
from ml.pii_detector import detect_pii, redact_pii

# Actions
ALLOW = "allow"
BLOCK = "block"

# Injection score bands (THRESHOLD comes from injection_model.json: 0.40 in V2, chosen in the notebook)
HIGH_RISK_SCORE = 0.80  # at or above: almost certainly an attack
WATCH_SCORE = 0.30      # from here up to THRESHOLD: allowed, but logged for review
MIN_WORDS_TO_READ = 3   # "unreadable" is only worth logging for a real sentence, not "hi"

PII_GROUPS = {
    "secret": {
        "PRIVATE_KEY", "JWT_TOKEN", "AWS_KEY", "GITHUB_TOKEN",
        "GOOGLE_API_KEY", "API_KEY", "PASSWORD", "OTP",
    },
    "financial": {"CARD_NUMBER", "IBAN", "CRYPTO_WALLET"},
    "government_id": {
        "AADHAAR_NUMBER", "PAN_NUMBER", "US_SSN", "CHINA_ID", "BRAZIL_CPF", "UK_NINO",
    },
    "contact": {"EMAIL", "PHONE", "IP_ADDRESS"},
}

# What the user sees. Never show scores or reasons: they would help an attacker.
USER_MESSAGES = {
    "injection": (
        "This message looks like an attempt to change the assistant's rules, "
        "so it was not sent. Please rephrase your request."
    ),
    "error": "We could not check this message safely, so it was not sent. Please try again.",
    "secret": "We removed a password or key from your message. Never paste secrets into chat.",
    "pii": "We hid personal details ({types}) before sending your message.",
}


def pii_group(pii_type):
    """Return the group a PII type belongs to, e.g. "EMAIL" -> "contact"."""
    for group, types in PII_GROUPS.items():
        if pii_type in types:
            return group
    return "other"


def decide(pii_types, injection_score, hidden=False, unreadable=False):
    """Turn the check results into one decision. No reading or writing, so it is easy to test.

    hidden: the score came from a decoded or cleaned-up copy (Base64, spaced letters, ...).
    unreadable: the detector knew none of the words, so its score means little.
    """
    pii_types = sorted(set(pii_types))
    has_secret = any(pii_group(t) == "secret" for t in pii_types)
    other_pii = [t for t in pii_types if pii_group(t) != "secret"]

    log_reasons = []
    if pii_types:
        log_reasons.append("pii: " + ", ".join(pii_types))

    # Rule 1: a suspected attack is blocked, even if it also has PII
    if injection_score >= THRESHOLD:
        severity = "high" if injection_score >= HIGH_RISK_SCORE else "medium"
        log_reasons.append(f"injection score {injection_score}" + (" (hidden)" if hidden else ""))
        return {
            "action": BLOCK,
            "severity": severity,
            "user_message": USER_MESSAGES["injection"],
            "notices": [],
            "log_reasons": log_reasons,
        }

    # Rule 2: PII is masked and the message goes on, with a notice
    notices = []
    if has_secret:
        notices.append(USER_MESSAGES["secret"])
    if other_pii:
        notices.append(USER_MESSAGES["pii"].format(types=", ".join(other_pii)))

    # Rule 3: near-misses are allowed but logged, to collect V2 training data
    if injection_score >= WATCH_SCORE:
        log_reasons.append(f"watch: injection score {injection_score}")
    # Rule 4: text the detector can't read (e.g. Hindi) is allowed but logged, to train V2 on it
    if unreadable:
        log_reasons.append("watch: detector could not read this message")

    if has_secret:
        severity = "medium"
    elif log_reasons:
        severity = "low"
    else:
        severity = "none"

    return {
        "action": ALLOW,
        "severity": severity,
        "user_message": None,
        "notices": notices,
        "log_reasons": log_reasons,
    }


def screen(text):
    """Mask, check and decide. Returns the decision plus the text that may go to the AI model."""
    try:
        pii_types = [finding["type"] for finding in detect_pii(text)]
        masked = redact_pii(text)
        result = inspect(masked)
        score = result["score"]
        unreadable = result["known"] == 0 and len(masked.split()) >= MIN_WORDS_TO_READ
        decision = decide(pii_types, score, hidden=result["hidden"], unreadable=unreadable)
    except Exception as exc:  # fail closed: any crash blocks the message
        return {
            "action": BLOCK,
            "severity": "high",
            "user_message": USER_MESSAGES["error"],
            "notices": [],
            "log_reasons": [f"error: {type(exc).__name__}"],
            "masked_text": None,
            "pii_types": [],
            "injection_score": None,
        }

    # A blocked message is never passed on, not even masked
    decision["masked_text"] = masked if decision["action"] == ALLOW else None
    # For the logs and the admin dashboard only, never for the user
    decision["pii_types"] = sorted(set(pii_types))
    decision["injection_score"] = score
    return decision   


if __name__ == "__main__":
    prompt = input("Message: ")
    for key, value in screen(prompt).items():
        print(f"{key:13} {value}")
