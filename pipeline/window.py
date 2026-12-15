"""Adaptive data window (request R25, Nov 15, 2026; R87, Dec 8, 2026; R109, Dec 15, 2026). Used by build_db.py, export.py, scrape.py.

For a build day D (UTC):
1. FLOOR = the release day R of the newest set that (a) has R < D (R87 launch hold: the release day itself still shows
   the old set; the new set shows from R+1 00:00 UTC) and (b) has at least 1 finished single-deck tournament on or after
   R (R25: never an empty deck table). The window never starts before FLOOR.
   Hold (R87): while a set with release <= D is newer than FLOOR, the window ENDS on its release day - 1 (no event of the
   new set counts for the old one) and window_for returns "hold" = {release, at} (data.json `nx`).
2. Days 1-7 of the set (D < FLOOR + 7): the window = FLOOR .. D ("early").
3. From day 8 (R87, one way): the length can only grow in a set: 7 -> 14 -> 21 (R109: whole weeks; was 7 -> 10 -> 14). On day x, if the current length has fewer
   than MIN_PLAYERS players, take the next longer step that has MIN_PLAYERS (else the last step); a longer step that
   does not have its full days since FLOOR yet is taken without a count (day 8 of a quiet set: 14, not 21). The length
   comes from a chain from FLOOR (no stored state). R25 hysteresis (SHORTER_FACTOR) is removed.
   Stable day (pipeline chat, Nov 15): the players of a length are counted on the same length of COMPLETE days, ending
   the day before x (x itself is still filling up). So the length is fixed for the whole day and changes only at
   midnight UTC.
"""
from datetime import date, timedelta

WINDOW_STEPS = [7, 14, 21]   # R109 (owner, Dec 15, 2026; was [7, 10, 14]): whole weeks, so each weekday counts equally
MIN_PLAYERS = 1750        # R87 (owner, Dec 8; was 1,500 in R25)
EARLY_DAYS = 7            # R87: the step rule starts on day EARLY_DAYS + 1 of a set (R + 7)
HOLD_DAYS = 1             # R87: a new set shows from release + HOLD_DAYS (00:00 UTC)
BIGE_SHARE = 25           # R25: report the biggest event when it has more than this % of the window's players


def _d(x):
    return x if isinstance(x, date) else date.fromisoformat(x[:10])


def _rels(day, releases):
    return sorted({_d(r) for r in releases if r and _d(r) <= _d(day)}, reverse=True)


def floor_for(day, tourns, releases):
    """tourns: [(tid, day, players, multi)]; releases: [release day, ...] of the sets (any order)."""
    day = _d(day)
    for rel in _rels(day, releases):
        if (day - rel).days < HOLD_DAYS:
            continue   # R87: the release day still shows the old set
        if any(not m and rel <= _d(t) <= day for _, t, _, m in tourns):
            return rel
    return None


def _players(tourns, lo, hi):
    return sum(p or 0 for _, t, p, m in tourns if not m and lo <= _d(t) <= hi)


def window_for(day, tourns, releases):
    """The window of build day `day` -> dict(start, end, wd, step, wr, players, floor[, hold]). Dates as ISO strings."""
    day = _d(day)
    floor = floor_for(day, tourns, releases)
    newest = (_rels(day, releases) or [None])[0]
    hold = newest if newest and (floor is None or newest > floor) else None
    end = min(day, hold - timedelta(days=1)) if hold else day   # R87: the old set's window ends before the new release
    floor = floor or end - timedelta(days=WINDOW_STEPS[-1] - 1)
    step, x = WINDOW_STEPS[0], floor
    while x <= end + timedelta(days=1) and x <= day:   # chain from FLOOR; the step of day x uses the days before x
        if (x - floor).days >= EARLY_DAYS:   # R87: from day 8, one way (R109: 7 -> 14 -> 21)
            steps = [s for s in WINDOW_STEPS if s >= step]
            step = steps[-1]
            for s in steps:   # a step that does not have s complete days since FLOOR yet is taken (it still fills)
                lo = x - timedelta(days=s)
                if lo < floor or _players(tourns, lo, x - timedelta(days=1)) >= MIN_PLAYERS:
                    step = s
                    break
        x += timedelta(days=1)
    start = max(floor, end - timedelta(days=step - 1))
    wd = (end - start).days + 1
    out = {"start": start.isoformat(), "end": end.isoformat(), "wd": wd, "step": step,
           "wr": "early" if wd < 7 else ("late" if wd > 7 else None),
           "players": _players(tourns, start, end), "floor": floor.isoformat()}
    if hold:
        out["hold"] = {"release": hold.isoformat(),
                       "at": f"{(hold + timedelta(days=HOLD_DAYS)).isoformat()}T00:00:00Z"}
    return out


def window_info(day, tourns, releases):
    """window_for(day) + wch (the start did not move by 0 or 1 day against the day before) + bige."""
    w = window_for(day, tourns, releases)
    y = window_for(_d(day) - timedelta(days=1), tourns, releases)
    if (_d(w["start"]) - _d(y["start"])).days not in (0, 1):
        w["wch"] = 1
    big = max(((p or 0, tid) for tid, t, p, m in tourns if not m and w["start"] <= t[:10] <= w["end"]), default=None)
    if big and w["players"] and big[0] / w["players"] * 100 > BIGE_SHARE:
        w["bige"] = [big[1], round(big[0] / w["players"] * 100, 1)]
    return w
