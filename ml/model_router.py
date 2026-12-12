"""Model router: decide which AI model answers a message.

Runs after the policy allows a message, on the masked text.
The first rule that matches decides; anything left over goes to the small model.
"""

import re

SMALL_MODEL = "smollm2-360m"
LARGE_MODEL = "gemini"
MAX_SMALL_WORDS = 60
LAST_LATIN_LETTER = 591  # letters above this code number are not English-style

HARD_WORDS = [
    # coding
    "code", "python", "javascript", "java", "sql", "regex", "debug", "bug",
    "algorithm", "recursion", "data structure", "compiler", "write a program",
    "error message", "stack trace",
    # thinking
    "analyze", "analyse", "compare", "architecture", "optimize", "prove",
    "derive", "step by step", "trade-off", "detailed explanation",
    # maths
    "solve", "calculate", "equation",
    # languages
    "translate",
]

# \b = whole words only, so "code" does not match "postcode"
HARD_PATTERN = re.compile(
    r"\b(" + "|".join(map(re.escape, HARD_WORDS)) + r")\b", re.IGNORECASE
)
# code blocks, Python functions, SQL, or lines ending in { } ;
CODE_PATTERN = re.compile(r"```|\bdef \w+\(|\bSELECT\b.+\bFROM\b|[{};]\s*$", re.MULTILINE)
# a number, an operator, a number: 245 * 18, 2x + 5 = 17
MATH_PATTERN = re.compile(r"\d\s*[-+*/^=]\s*\d")


def route(prompt):
    """Return (model_name, reason)."""
    words = len(prompt.split())
    if words > MAX_SMALL_WORDS:
        return LARGE_MODEL, f"long prompt ({words} words)"

    if CODE_PATTERN.search(prompt):
        return LARGE_MODEL, "contains code"

    match = HARD_PATTERN.search(prompt)
    if match:
        return LARGE_MODEL, f"hard word: {match.group(1).lower()}"

    if MATH_PATTERN.search(prompt):
        return LARGE_MODEL, "contains maths"

    if any(ch.isalpha() and ord(ch) > LAST_LATIN_LETTER for ch in prompt):
        return LARGE_MODEL, "not in English letters"

    return SMALL_MODEL, "short and simple"


if __name__ == "__main__":
    prompt = input("Message: ")
    print(route(prompt))
