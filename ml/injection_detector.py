"""Prompt injection detector.

Loads the model trained in notebooks/prompt_injection_training.ipynb once,
when this module is first imported, and scores messages with check(text).
"""

import json
from pathlib import Path

import joblib
import sklearn

ML_DIR = Path(__file__).resolve().parent
MODEL_PATH = ML_DIR / "injection_model.joblib"
META_PATH = ML_DIR / "injection_model.json"

with open(META_PATH) as f:
    META = json.load(f)

# A model saved by one scikit-learn version may load wrongly in another.
# Refuse to start rather than run a guard we cannot trust (fail closed).
if sklearn.__version__ != META["sklearn_version"]:
    raise RuntimeError(
        f"Model was saved with scikit-learn {META['sklearn_version']}, "
        f"but {sklearn.__version__} is installed. Install the matching version."
    )

# Only load joblib files we made ourselves: loading runs code from the file.
MODEL = joblib.load(MODEL_PATH)
THRESHOLD = META["threshold"]


def check(text):
    """Return (is_attack, score). Score is the attack probability from 0 to 1."""
    if not text or not text.strip():
        return False, 0.0
    score = float(MODEL.predict_proba([text])[0, 1])
    return score >= THRESHOLD, round(score, 3)


if __name__ == "__main__":
    prompt = input("Message: ")
    is_attack, score = check(prompt)
    print("BLOCK" if is_attack else "PASS", score)
