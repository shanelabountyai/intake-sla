"""A second reading of the calendar and clock arithmetic (PRD sections 7 and 8), in Python stdlib only.

It shares nothing with the TypeScript engines: dates come from `datetime`, and open time is a per-day table of 1,440
minute flags built one minute at a time. Agreement between the two is agreement between two readings of one text by
the same author; it is reported as a count, never as proof.

Usage: python3 -I tools/oracle.py fixtures/generated/cases.json > fixtures/generated/expected.json
"""

import json
import sys
from datetime import datetime, timedelta

FMT = "%Y-%m-%dT%H:%M"
DAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]  # datetime.weekday(): Monday is 0
SEARCH_DAYS = 366


class Exhausted(Exception):
    pass


def _minute(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


class Calendar:
    def __init__(self, doc):
        self.week = doc["week"]
        self.closed = set(doc["closed_dates"])
        self.special = doc["special_hours"]
        self._flags = {}

    def flags(self, date):
        """1,440 booleans for one date: True where the minute is open."""
        key = date.isoformat()
        if key not in self._flags:
            if key in self.closed:
                spans = []
            elif key in self.special:
                spans = self.special[key]
            else:
                spans = self.week[DAY_KEYS[date.weekday()]]
            row = bytearray(1440)
            for start, end in spans:
                for m in range(_minute(start), _minute(end)):
                    row[m] = 1
            self._flags[key] = row
        return self._flags[key]

    def is_open(self, t):
        return self.flags(t.date())[t.hour * 60 + t.minute] == 1


def parse(s):
    return datetime.strptime(s, FMT)


def fmt(t):
    return t.strftime(FMT)


def between(cal, a, b):
    """Open minutes in [a, b), walking one minute at a time."""
    if a > b:
        raise ValueError("RANGE_INVALID")
    n = 0
    t = a
    while t < b:
        # Whole closed days are skipped; everything else is counted minute by minute.
        if t.hour == 0 and t.minute == 0 and t + timedelta(days=1) <= b and sum(cal.flags(t.date())) == 0:
            t += timedelta(days=1)
            continue
        if cal.is_open(t):
            n += 1
        t += timedelta(minutes=1)
    return n


def add(cal, a, n):
    """The earliest t >= a with between(a, t) == n."""
    if n == 0:
        return a
    last_date = a.date() + timedelta(days=SEARCH_DAYS)
    t = a
    left = n
    while t.date() <= last_date:
        if t.hour == 0 and t.minute == 0 and sum(cal.flags(t.date())) < left:
            left -= sum(cal.flags(t.date()))  # a whole day that cannot finish the count
            t += timedelta(days=1)
            continue
        if cal.is_open(t):
            left -= 1
            if left == 0:
                return t + timedelta(minutes=1)
        t += timedelta(minutes=1)
    raise Exhausted()


def elapsed(cal, spans, now):
    """Open minutes inside the counting spans, each cut at now."""
    total = 0
    for start, end in spans:
        lo, hi = parse(start), min(parse(end), now)
        if hi > lo:
            total += between(cal, lo, hi)
    return total


def answer(case, calendars):
    cal = calendars[case["calendar"]]
    a = case["args"]
    if case["op"] == "between":
        return {"minutes": between(cal, parse(a["a"]), parse(a["b"]))}
    if case["op"] == "add":
        try:
            return {"at": fmt(add(cal, parse(a["a"]), a["n"]))}
        except Exhausted:
            return {"error": "CALENDAR_EXHAUSTED"}
    if case["op"] == "elapsed":
        return {"minutes": elapsed(cal, a["spans"], parse(a["now"]))}
    raise ValueError(case["op"])


def main(path):
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)
    calendars = [Calendar(c) for c in doc["calendars"]]
    out = {"seed": doc["seed"], "count": len(doc["cases"]), "answers": [answer(c, calendars) for c in doc["cases"]]}
    sys.stdout.write(json.dumps(out, indent=1, sort_keys=True) + "\n")


if __name__ == "__main__":
    main(sys.argv[1])
