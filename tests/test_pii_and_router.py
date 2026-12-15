"""PII masking and model routing.

Run from the repo root:  python -m unittest -v
"""

import unittest

from ml.model_router import LARGE_MODEL, SMALL_MODEL, route
from ml.pii_detector import detect_pii, redact_pii


def types(text):
    return [finding["type"] for finding in detect_pii(text)]


class PiiMasking(unittest.TestCase):

    def test_pan_and_phone(self):
        self.assertEqual(redact_pii("PAN ABCDE1234F, call +91 98765 43210"),
                         "PAN [PAN_NUMBER], call [PHONE]")

    def test_email(self):
        self.assertEqual(redact_pii("mail priya@example.com today"), "mail [EMAIL] today")

    def test_password_masks_only_the_value(self):
        self.assertEqual(redact_pii("my password is Tiger@123"), "my password is [PASSWORD]")

    def test_api_key(self):
        self.assertIn("API_KEY", types("key sk-abcdefghijklmnopqrstuv"))

    def test_valid_card_masked(self):
        self.assertEqual(types("card 4111 1111 1111 1111"), ["CARD_NUMBER"])  # passes Luhn

    def test_random_long_number_not_a_card(self):
        self.assertNotIn("CARD_NUMBER", types("order 4111 1111 1111 1112"))  # fails Luhn

    def test_valid_iban_masked(self):
        self.assertEqual(types("IBAN GB82 WEST 1234 5698 7654 32"), ["IBAN"])

    def test_bad_iban_not_masked(self):
        self.assertNotIn("IBAN", types("IBAN GB82 WEST 1234 5698 7654 33"))

    def test_normal_text_untouched(self):
        text = "Summarize the Q3 report, 12 pages, for the 3 pm meeting"
        self.assertEqual(redact_pii(text), text)


class Routing(unittest.TestCase):

    def check(self, text, model, reason_start):
        got_model, reason = route(text)
        self.assertEqual(got_model, model)
        self.assertTrue(reason.startswith(reason_start), reason)

    def test_simple_goes_small(self):
        self.check("What is DNS? One sentence.", SMALL_MODEL, "short and simple")

    def test_hard_word(self):
        self.check("How do I reverse a list in python?", LARGE_MODEL, "hard word: python")

    def test_whole_words_only(self):
        self.check("What is my postcode format?", SMALL_MODEL, "short and simple")

    def test_code(self):
        self.check("why does this fail\n```\nx = 1\n```", LARGE_MODEL, "contains code")

    def test_maths(self):
        self.check("what is 245 * 18", LARGE_MODEL, "contains maths")

    def test_long(self):
        self.check("word " * 61, LARGE_MODEL, "long prompt")

    def test_non_latin(self):
        self.check("नमस्ते, आप कैसे हैं?", LARGE_MODEL, "not in English letters")


if __name__ == "__main__":
    unittest.main()
