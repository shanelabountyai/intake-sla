"""The oracle's own tests: the PRD's calendar examples (section 7.1), answered by the oracle alone."""

import json
import os
import unittest

from oracle import Calendar, add, between, elapsed, parse, fmt, Exhausted

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "config", "desk", "calendar.json"), encoding="utf-8") as f:
    CAL = Calendar(json.load(f))


def d(s):
    return parse("2027-01-" + s)


class PrdExamples(unittest.TestCase):
    def test_between(self):
        for a, b, n in [("04T10:00", "04T15:30", 330), ("04T16:00", "05T10:00", 120), ("08T16:30", "11T09:45", 75),
                        ("09T12:00", "11T09:00", 0), ("10T23:00", "11T10:15", 75), ("15T15:00", "19T11:00", 240),
                        ("21T16:00", "25T09:30", 330)]:
            self.assertEqual(between(CAL, d(a), d(b)), n, a)

    def test_add(self):
        for a, n, t in [("04T09:00", 480, "04T17:00"), ("04T09:00", 481, "05T09:01"), ("08T16:30", 60, "11T09:30"),
                        ("09T12:00", 1, "11T09:01"), ("15T16:00", 120, "19T10:00"), ("04T10:00", 0, "04T10:00")]:
            self.assertEqual(fmt(add(CAL, d(a), n)), "2027-01-" + t, a)

    def test_elapsed_we12(self):
        # WE-12: counting Wed 01-13 09:00 to Fri 01-15 16:00, then from Sat 01-16 11:00; at Wed 01-20 12:00: 2040.
        self.assertEqual(elapsed(CAL, [["2027-01-13T09:00", "2027-01-15T16:00"], ["2027-01-16T11:00", "2027-01-20T12:00"]], d("20T12:00")), 2040)

    def test_range_and_exhausted(self):
        with self.assertRaises(ValueError):
            between(CAL, d("05T09:00"), d("04T09:00"))
        with self.assertRaises(Exhausted):
            add(CAL, d("04T09:00"), 480 * 400)


if __name__ == "__main__":
    unittest.main()
