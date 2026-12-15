"""Prompt injection detector.

Loads the model trained in notebooks/prompt_injection_training.ipynb once,
when this module is first imported, and scores messages with check(text).
"""

import json
from pathlib import Path

import joblib
import sklearn

from ml.text_tricks import decoded_chunks, join_spaced_letters, plain_unicode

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


def views(text):
    """The text, plus copies with hiding tricks undone: spaced letters, look-alikes, invisible
    characters and Base64. An attacker hides words from the model; these copies show them again."""
    cleaned = join_spaced_letters(plain_unicode(text))
    found = [cleaned] if cleaned != text else []
    found += [join_spaced_letters(plain_unicode(d)) for d in decoded_chunks(cleaned)]
    return [text] + found


def inspect(text):
    """Score every view and keep the worst. Returns:
    score:  attack probability from 0 to 1
    hidden: True if the worst score came from a cleaned-up or decoded copy
    known:  how many words and word pairs the model knows, in the view it read best.
            0 means the model saw nothing it learned (another language, gibberish), so its
            score is only its starting guess.
    """
    if not text or not text.strip():
        return {"score": 0.0, "hidden": False, "known": 0}
    texts = views(text)
    scores = MODEL.predict_proba(texts)[:, 1]
    worst = int(scores.argmax())
    known = int(MODEL["tfidf"].transform(texts).getnnz(axis=1).max())
    return {"score": round(float(scores[worst]), 3), "hidden": worst > 0, "known": known}


def check(text):
    """Return (is_attack, score). Score is the attack probability from 0 to 1."""
    score = inspect(text)["score"]
    return score >= THRESHOLD, score


if __name__ == "__main__":
    prompt = input("Message: ")
    result = inspect(prompt)
    print("BLOCK" if result["score"] >= THRESHOLD else "PASS", result)
