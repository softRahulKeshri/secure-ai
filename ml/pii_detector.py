import re

# Top 20 PII patterns, grouped by category. Used with re.IGNORECASE.
#
# When two patterns match the same text, the longer match wins (see detect_pii).
# If both are the same length, the one listed first here wins.
#
# If a pattern has a group called "value", only that part is masked.
# Example: in "password is Tiger@123", only "Tiger@123" is hidden.
#
# Patterns listed in CHECKS (section 2) must also pass that check.
# That stops ordinary numbers, such as order ids, from being masked.

PII_PATTERNS = {
    # ---------- Credentials and secrets (leaked most often at work) ----------
    # The whole block, from BEGIN to END. The secret is the lines in between.
    # If the END line is missing (a cut-off paste), mask to the end of the text.
    "PRIVATE_KEY": (r"-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----[\s\S]*?"
                    r"(?:-----END (?:[A-Z]+ )*PRIVATE KEY-----|\Z)"),
    "JWT_TOKEN": r"\beyJ[\w-]+\.eyJ[\w-]+\.[\w-]+",
    "AWS_KEY": r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b",
    "GITHUB_TOKEN": r"\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_\w{60,})",
    "GOOGLE_API_KEY": r"\bAIza[0-9A-Za-z_-]{35}\b",
    "API_KEY": r"\bsk-[\w-]{16,}",
    "PASSWORD": r"\b(?:password|passwd|pwd)\s*(?:is|:|=)\s*(?P<value>[^\s,;]+)",
    "OTP": r"\botp\b\D{0,15}(?P<value>\d{4,8})\b",

    # ---------- Contact ----------
    # (?<![\w.+-]) = only start where a word starts. Without it, a long run of
    # letters is retried from every position, and 20,000 letters took 1.6 s.
    "EMAIL": r"(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[A-Za-z]{2,})+",

    # ---------- Financial ----------
    "IBAN": r"\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b",
    "CARD_NUMBER": r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)",
    "CRYPTO_WALLET": r"\b0x[a-fA-F0-9]{40}\b",

    # ---------- National IDs (largest populations first) ----------
    "CHINA_ID": r"(?<!\d)\d{17}[\dX](?![\dX])",
    "AADHAAR_NUMBER": r"(?<!\d)(?<!\d[ -])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![ -]?\d)",
    "PAN_NUMBER": r"\b[A-Z]{5}\d{4}[A-Z]\b",
    "US_SSN": r"\b(?!000|666|9\d\d)\d{3}-(?!00)\d{2}-(?!0000)\d{4}\b",
    "BRAZIL_CPF": r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b",
    "UK_NINO": r"\b(?!BG|GB|NK|KN|TN|NT|ZZ)[A-CEGHJ-PR-TW-Z][A-CEGHJ-NPR-TW-Z] ?\d{2} ?\d{2} ?\d{2} ?[A-D]\b",

    # ---------- Phone: any country written with +code, or an Indian mobile ----------
    "PHONE": (r"(?<![\w+])\+[1-9]\d{0,2}(?:[ -]?\d){6,14}(?!\d)"
              r"|(?<![\d+])(?<!\d[ -])0?[6-9]\d{4}[ -]?\d{5}(?!\d)"),

    # ---------- Network ----------
    "IP_ADDRESS": r"\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b",
}

# Verhoeff tables for the Aadhaar check. They do the maths; no need to memorise them.
VERHOEFF_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
VERHOEFF_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 8, 7, 0, 6], [4, 2, 8, 6, 5, 7, 3, 9, 1, 0],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]

# Weights for the China ID check, and the character each remainder points to.
CHINA_ID_WEIGHTS = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2]
CHINA_ID_CHECK_CHARS = "10X98765432"


# =============================================================================
# 2. CHECKS (helper functions)
# Each one takes the matched text and returns True if it is real.
# =============================================================================

def passes_luhn(number):
    """Card numbers: double every second digit from the right; the total must end in 0."""
    digits = [int(d) for d in re.sub(r"\D", "", number)]

    if not 13 <= len(digits) <= 19:
        return False

    total = 0
    parity = len(digits) % 2

    for i, digit in enumerate(digits):
        if i % 2 == parity:
            digit *= 2
            if digit > 9:
                digit -= 9
        total += digit

    return total % 10 == 0


def passes_iban(text):
    """IBAN: move the first 4 characters to the end and turn letters into
    numbers (A=10 ... Z=35). Divided by 97, the result must leave 1."""
    iban = re.sub(r"\s", "", text).upper()
    moved = iban[4:] + iban[:4]
    try:
        as_number = "".join(str(int(c, 36)) for c in moved)
    except ValueError:
        # re.IGNORECASE lets [A-Z] match look-alike letters, such as the
        # Kelvin sign "K". int() can't read those, so this isn't a real IBAN.
        return False
    return int(as_number) % 97 == 1


def passes_verhoeff(text):
    """Aadhaar: the last digit is a Verhoeff check digit."""
    check = 0
    for i, digit in enumerate(int(c) for c in reversed(re.sub(r"\D", "", text))):
        check = VERHOEFF_D[check][VERHOEFF_P[i % 8][digit]]
    return check == 0


def passes_china_id(text):
    """China resident ID: each of the first 17 digits has a weight, and the
    weighted total picks the 18th character."""
    total = sum(int(d) * w for d, w in zip(text[:17], CHINA_ID_WEIGHTS))
    return CHINA_ID_CHECK_CHARS[total % 11] == text[17].upper()


def passes_cpf(text):
    """Brazil CPF: the last 2 digits are calculated from the first 9."""
    digits = [int(d) for d in re.sub(r"\D", "", text)]
    if len(set(digits)) == 1:          # 111.111.111-11 passes the maths but isn't real
        return False
    for n in (9, 10):
        total = sum(d * (n + 1 - i) for i, d in enumerate(digits[:n]))
        if total * 10 % 11 % 10 != digits[n]:
            return False
    return True


# Which pattern needs which check. This must come AFTER the functions above,
# because Python can only point to a function that already exists.
CHECKS = {
    "CARD_NUMBER": passes_luhn,
    "IBAN": passes_iban,
    "AADHAAR_NUMBER": passes_verhoeff,
    "CHINA_ID": passes_china_id,
    "BRAZIL_CPF": passes_cpf,
}


# =============================================================================
# 3. MAIN API
# =============================================================================

def detect_pii(text):
    findings = []

    for pii_type, pattern in PII_PATTERNS.items():
        for match in re.finditer(pattern, text, re.IGNORECASE):
            # mask only the "value" group if the pattern has one
            part = "value" if "value" in match.groupdict() else 0
            start, end = match.span(part)
            value = text[start:end]

            check = CHECKS.get(pii_type)
            if check and not check(value):
                continue
            findings.append({
                "type": pii_type,
                "value": value,
                "start": start,
                "end": end
            })

    # Prefer longer matches when patterns overlap
    findings.sort(key=lambda x: (x["start"], -(x["end"] - x["start"])))

    non_overlapping = []
    last_end = -1

    for item in findings:
        if item["start"] >= last_end:
            non_overlapping.append(item)
            last_end = item["end"]

    return non_overlapping


def redact_pii(text):
    findings = detect_pii(text)

    # Replace from right to left so indices remain valid
    for item in reversed(findings):
        replacement = f"[{item['type']}]"

        text = (
            text[:item["start"]]
            + replacement
            + text[item["end"]:]
        )

    return text


# Runs only when you start this file directly (python ml/pii_detector.py),
# not when another file imports it.
if __name__ == "__main__":
    prompt = input("Type a message: ")
    print(redact_pii(prompt))
