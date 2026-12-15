"""Turns a list of example messages into one test per message, so a failure names the message."""

import re
import unittest


def add_cases(test_class, prefix, cases, check, known_gap=False):
    """Add a test method to test_class for every case.

    known_gap=True marks cases the code gets wrong today. They are reported as "expected failure",
    so the suite stays green, and as "unexpected success" once a fix makes them pass: then move
    the case into the normal list.
    """
    for i, case in enumerate(cases):
        slug = re.sub(r"\W+", "_", str(case)[:40]).strip("_").lower()

        def test(self, case=case):
            check(self, case)

        if known_gap:
            test = unittest.expectedFailure(test)
        setattr(test_class, f"test_{prefix}_{i:02d}_{slug}", test)
