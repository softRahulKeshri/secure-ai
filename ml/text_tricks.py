"""Undo tricks that hide words from a pattern or a model, while a person or an AI can still read them.

Used by the injection detector (on questions) and the output guard (on answers).
"""

import base64
import binascii
import re
import unicodedata

BASE64_CHUNK = re.compile(r"[A-Za-z0-9+/]{8,}={0,2}")
MAX_DECODED = 20  # decode at most this many chunks per text, so a huge text stays fast

# Three or more single letters with one space between them: "i g n o r e". A double space ends a word.
SPACED_LETTERS = re.compile(r"(?<!\S)(?:\w )(?:\w ){1,}\w(?!\S)")


def plain_unicode(text):
    """Look-alike letters made plain (ｒｍ -> rm) and invisible characters removed."""
    text = unicodedata.normalize("NFKC", text)
    # Zero-width spaces, joiners and direction marks are Unicode category "Cf"
    return "".join(ch for ch in text if unicodedata.category(ch) != "Cf")


def join_spaced_letters(text):
    """'i g n o r e  a l l' -> 'ignore all'."""
    return SPACED_LETTERS.sub(lambda m: m.group(0).replace(" ", ""), text)


def decoded_chunks(text):
    """Readable text hidden as Base64, e.g. cm0gLXJmIC8= -> rm -rf /."""
    found = []
    for chunk in BASE64_CHUNK.findall(text)[:MAX_DECODED]:
        if len(chunk) % 4:
            continue
        try:
            decoded = base64.b64decode(chunk, validate=True).decode("ascii")
        except (binascii.Error, UnicodeDecodeError):
            continue
        if decoded.isprintable():
            found.append(decoded)
    return found
