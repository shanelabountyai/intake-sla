"""Seeded generator for the oracle cases (PHASE-1-PLAN step 1.13). Prints the seed and the count.

Usage: python3 -I tools/gen_cases.py --seed 20261207 --count 2000 > fixtures/generated/cases.json
"""

import argparse
import json
import random
import sys
from datetime import date, datetime, timedelta

FMT = "%Y-%m-%dT%H:%M"
DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
CALENDARS = 20


def hhmm(m):
    return "%02d:%02d" % (m // 60, m % 60)


def day_spans(rng):
    """0 to 3 sorted, non-overlapping intervals; touching allowed; an end may be 24:00."""
    cuts = sorted(rng.sample(range(0, 1441, 15), 2 * rng.randint(0, 3)))
    spans = [[cuts[i], cuts[i + 1]] for i in range(0, len(cuts), 2)]
    if len(spans) > 1 and rng.random() < 0.2:
        spans[1][0] = spans[0][1]  # touching
    return [[hhmm(s), hhmm(e)] for s, e in spans if e > s]


def calendar(rng, i):
    week = {d: day_spans(rng) for d in DAYS}
    if not any(week.values()):
        week["wed"] = [["09:00", "17:00"]]
    start = date(2027, 1, 1)
    dates = sorted({(start + timedelta(days=rng.randint(0, 420))).isoformat() for _ in range(rng.randint(0, 12))})
    closed = [d for d in dates if rng.random() < 0.6]
    special = {d: day_spans(rng) for d in dates if d not in closed}
    return {"id": "gen-%02d" % i, "utc_offset_minutes": 0, "week": week, "closed_dates": closed, "special_hours": special}


def when(rng):
    return datetime(2027, 1, 1) + timedelta(minutes=rng.randint(0, 300 * 1440))


def case(rng, i):
    cal = rng.randrange(CALENDARS)
    op = rng.choice(["between", "add", "elapsed"])
    a = when(rng)
    if op == "between":
        b = a + timedelta(minutes=rng.randint(0, 60 * 1440))
        args = {"a": a.strftime(FMT), "b": b.strftime(FMT)}
    elif op == "add":
        args = {"a": a.strftime(FMT), "n": rng.choice([0, 1, rng.randint(1, 600), rng.randint(1, 20000)])}
    else:
        cuts = sorted(rng.randint(0, 60 * 1440) for _ in range(2 * rng.randint(1, 4)))
        spans = [[(a + timedelta(minutes=cuts[k])).strftime(FMT), (a + timedelta(minutes=cuts[k + 1])).strftime(FMT)] for k in range(0, len(cuts), 2)]
        now = a + timedelta(minutes=rng.randint(0, 60 * 1440))
        args = {"spans": spans, "now": now.strftime(FMT)}
    return {"id": "G-%04d" % i, "calendar": cal, "op": op, "args": args}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--seed", type=int, required=True)
    p.add_argument("--count", type=int, required=True)
    o = p.parse_args()
    rng = random.Random(o.seed)
    doc = {
        "seed": o.seed,
        "calendars": [calendar(rng, i) for i in range(CALENDARS)],
        "cases": [case(rng, i) for i in range(o.count)],
    }
    sys.stdout.write(json.dumps(doc, indent=1, sort_keys=True) + "\n")
    sys.stderr.write("gen_cases: seed %d, %d cases, %d calendars\n" % (o.seed, o.count, CALENDARS))


if __name__ == "__main__":
    main()
