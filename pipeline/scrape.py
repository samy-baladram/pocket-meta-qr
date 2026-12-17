"""Fetch completed Pokémon TCG Pocket tournaments from Limitless Play into data/ (spec: docs/DATA.md).

  python pipeline/scrape.py run [--since YYYY-MM-DD] [--max-requests N] [--data DIR]

Each run first reads the set list (pocket.limitlesstcg.com/cards). The current set = the newest set with a
release date of today or earlier. --since defaults to its release date. data/sets.json keeps the list.
The completed Standard events come from the HTML list page (1 page per run). Since Nov 30, 2026, everything else
comes from the Limitless public API (3 calls per new tournament: details, standings with every decklist, pairings)
-> data/raw/YYYY/MM/<tid>.json, and the decklists of the decklist rule (DECKLIST_RULE) -> data/decklists/<tid>.json
({pid: [{"i": builder code, "e": energy or null}]}, kept forever). Queued lists: 1 standings call per event.
The run stops at --max-requests; the next run continues. It exits with code 1 when a page does not parse.
"""
import argparse, glob, json, os, re, sys, time
from datetime import date, datetime, timedelta, timezone

import requests
from bs4 import BeautifulSoup

BASE = "https://play.limitlesstcg.com"
SETS_URL = "https://pocket.limitlesstcg.com/cards"
UA = "pocket-meta-qr/0.1 (+https://github.com/samy-baladram/pocket-meta-qr)"
API = BASE + "/api"       # Limitless public API (Nov 30, 2026; no key)
DELAY = 2.0                # seconds between HTML requests (the 2 HTML pages: completed list, set list)
API_DELAY = 6.5            # seconds between API calls: the API allows 50 calls / 5 min without a key (= 1 per 6 s)
RETRY_WAIT = (10, 60)      # backoff on HTTP 429 / 5xx
SETS_EVERY_H = 6           # the set list page is read again only after this many hours (data/sets.json "updated")
LIST_SIZE = 150            # rows read from the completed-tournaments list
MIN_PLAYERS = 8
# Decklists fetched per tournament (decision Nov 11, 2026, request R11):
#   single-deck events: every placed player with a winning record (W > L; ties do not count), and (R22, rule wl2)
#   every player in the top 25 %. A "top player" (R22) is W - L >= 2 or top 25 % (now export.py TOP_MIN_NET, 3 since Dec 3, 2026); W > L also gives the "close" lists;
#   multi-deck events (lists used only for energy votes): the old rule, top 25 % of the players, at least 8, at most 32.
# Before Nov 11 it was the top-25 % rule for all events (and a fixed top 16 before Nov 9); those lists stay.
# R46 (Nov 29, 2026, rule all1): single-deck events: EVERY placed player with a public list (any record), for the
#   "players with this exact list" count (na / ra). export.py still uses only the old rule's lists ("core") for the
#   energy votes and the Latest Events entries. queue_more_places() queues the backfill (events of the current set).
DECKLIST_SHARE, DECKLIST_MIN, DECKLIST_MAX = 0.25, 8, 32
DECKLIST_RULE = "all2"     # index["done"][tid]["rule"]: the rule already queued for that event (wl1: W > L only;
                           # wl2: W > L or top 25 %, Nov 14 to Nov 29, 2026; all1: every placed player, R46, Nov 29;
                           # all2: + the players who dropped (no place), Dec 7, owner)
# "Below the cut" (R11b): for a deck with BELOW_CUT_SHARE % or more of the 7-day window and no top player there, the
# list of its best-placed player (single-deck events). The page shows decks from 0.2 %; 0.1 % gives a margin.
BELOW_CUT_SHARE, WINDOW_DAYS = 0.1, 7
BELOW_CUT_DAYS = 21   # R25: the longest adaptive window (pipeline/window.py WINDOW_STEPS[-1]; R109, Dec 15, 2026: was 14)


def decklist_count(players):
    return max(DECKLIST_MIN, min(DECKLIST_MAX, round(players * DECKLIST_SHARE)))


def decklist_pids(raw):
    """Player ids whose decklist we keep, best places first (see DECKLIST_RULE)."""
    ranked = sorted((e for e in raw["entries"] if e["has_list"] and e["place"] is not None), key=lambda e: e["place"])
    if raw["multi_deck"]:
        return [e["pid"] for e in ranked[:decklist_count(raw["players"])]]
    # R46 (all1): every placed player, any record. Dec 7, 2026 (owner, all2): also the players who dropped (no place on
    # Limitless; about half the players), so na / ra count the same players as the deck win rate.
    return [e["pid"] for e in ranked] + [e["pid"] for e in raw["entries"] if e["has_list"] and e["place"] is None]
SKIP_PHRASES = ("special rules", "special rule", "suspended cards", "suspended card")
RAW_VERSION = 1
# R110 (Dec 17, 2026): an event where fewer than RECHECK_SHARE of the entries have a deck (lists not public yet, or
# only a few players gave one), or with no deck at all ("no deck data"), is fetched again every RECHECK_EVERY_H hours
# for RECHECK_FOR_H hours after its first fetch. The newer file is kept when it has more decks. After RECHECK_FOR_H
# hours, a done event that is still under RECHECK_SHARE gets index["done"][tid]["lowcov"] = [with a deck, entries].
RECHECK_SHARE, RECHECK_EVERY_H, RECHECK_FOR_H = 0.5, 6, 48


class ParseError(Exception):
    pass


class Budget(Exception):
    pass


# ---------------------------------------------------------------- fetch

class Fetcher:
    def __init__(self, max_requests):
        self.max = max_requests
        self.count = 0
        self.last = 0.0
        self.s = requests.Session()
        self.s.headers["User-Agent"] = UA

    def get(self, path, delay=DELAY):
        """path: a path on BASE, or a full https URL (the set list is on another Limitless host)."""
        return self._get(path, delay).text

    def json(self, path):
        """1 API call (API + path). Pace API_DELAY; when the rate-limit header says 1 call is left, wait for the
        window to reset (header "ratelimit": '"50-in-5min"; r=<left>; t=<seconds to reset>')."""
        r = self._get(API + path, API_DELAY)
        m = re.search(r"r=(\d+);\s*t=(\d+)", r.headers.get("ratelimit", ""))
        if m and int(m.group(1)) <= 1:
            print(f"  API limit: {m.group(1)} call left; waiting {int(m.group(2)) + 1} s")
            time.sleep(int(m.group(2)) + 1)
        return r.json()

    def _get(self, path, delay):
        if self.count >= self.max:
            raise Budget()
        url = path if path.startswith("https://") else BASE + path
        for attempt in range(len(RETRY_WAIT) + 1):
            wait = self.last + delay - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            self.count += 1
            self.last = time.monotonic()
            r = self.s.get(url, timeout=60)
            if r.status_code == 200:
                return r
            if r.status_code in (429, 500, 502, 503, 504) and attempt < len(RETRY_WAIT):
                print(f"  HTTP {r.status_code} on {path}; retry in {RETRY_WAIT[attempt]} s")
                time.sleep(RETRY_WAIT[attempt])
                continue
            raise RuntimeError(f"HTTP {r.status_code} on {path}")


# ---------------------------------------------------------------- parsers (pure: html -> data)

def soup(html):
    return BeautifulSoup(html, "html.parser")


def pid_of(href):
    m = re.search(r"/player/([^/?#]+)", href or "")
    return m.group(1) if m else None


def text(el):
    return el.get_text(" ", strip=True) if el else ""


SET_CODE = re.compile(r"^[A-Z]\d+[a-z]?$|^P-[A-Z]$")


def parse_sets(html):
    """Set list page -> [{code, name, release, cards}] in page order (newest first).
    Same method as update_sets_index() in tcg-deck-analyzer: the page text has 4 lines per set:
    name, code, release date ("29 Oct 26"), card count."""
    # "\n" between elements: works also when the HTML has no line breaks between the cells.
    lines = [ln.strip() for ln in soup(html).get_text("\n").split("\n") if ln.strip()]
    out, seen = [], set()
    for i in range(len(lines) - 3):
        name, code, date_s, count_s = lines[i:i + 4]
        if not (SET_CODE.match(code) and count_s.isdigit()) or code in seen:
            continue
        try:
            release = datetime.strptime(date_s, "%d %b %y").strftime("%Y-%m-%d")
        except ValueError:
            release = None
        seen.add(code)
        out.append({"code": code, "name": name, "release": release, "cards": int(count_s)})
    if not any(s["release"] for s in out):
        raise ParseError("sets: no set with a release date")
    return out


def current_set(sets, today):
    """Newest set released on or before today (YYYY-MM-DD). Promo sets (P-A, ...) do not count."""
    released = [s for s in sets if s["release"] and s["release"] <= today and not s["code"].startswith("P-")]
    if not released:
        raise ParseError("sets: no released set")
    return max(released, key=lambda s: s["release"])


def parse_list(html):
    """Completed-tournaments list -> [{id, date, name, organizer, players}] (newest first)."""
    tb = soup(html).find("table", class_="completed-tournaments")
    if not tb:
        raise ParseError("list: no table.completed-tournaments")
    out = []
    for tr in tb.find_all("tr"):
        if not tr.get("data-date"):
            continue
        a = tr.find("a", href=re.compile(r"^/tournament/[^/]+/"))
        if not a:
            continue
        out.append({
            "id": a["href"].split("/")[2],
            "date": tr["data-date"],
            "name": tr.get("data-name", "").strip(),
            "organizer": tr.get("data-organizer", "").strip(),
            "players": int(tr.get("data-players") or 0),
        })
    if not out:
        raise ParseError("list: 0 rows")
    return out


# ---------------------------------------------------------------- Limitless API (Nov 30, 2026)
# Details, standings (with every decklist and its energy) and all pairings come from the public API
# (https://docs.limitlesstcg.com/developer; no key; limit 50 calls / 5 min). Checked on 5 stored events (708 players,
# 2,129 matches, 237 lists): the same places, records, decks, lists, energy and matches as the HTML pages.
# The HTML "completed Standard events" list stays the selector: the API list has no format (custom formats too).

HEX_ID = re.compile(r"^[0-9a-f]{24}$")


def _iso(d):
    """API date "2026-11-29T03:00:00.000Z" -> "2026-11-29T03:00:00Z" (the raw format)."""
    return re.sub(r"\.\d+Z$", "Z", d) if d else d


def details_skip(det):
    """API details -> skip reason or None (same reasons as the HTML rules text: banned = "suspended cards")."""
    if det.get("specialRules"):
        return "special rules"
    if det.get("bannedCards"):
        return "suspended cards"
    return None


def _builder(dlist):
    """API decklist {pokemon, trainer, energy} -> the Limitless builder code ("3" + count setLen numLen set num per
    card, "P-A" written "P0A"), the same code as the decklist page's builder link."""
    out = "3"
    for part in ("pokemon", "trainer"):
        for c in dlist.get(part) or []:
            st = c["set"].replace("P-", "P0")
            num = str(int(c["number"]))
            out += f"{c['count']}{len(st)}{len(num)}{st}{num}"
    return out


def _deck_lists(s, multi):
    """Standings row -> [{"i": code, "e": energy or None}] (1 per deck, deck order)."""
    if multi:
        dls = s.get("decklists") or {}
        items = [dls[k] for k in sorted(dls, key=int)] if isinstance(dls, dict) else []
    else:
        items = [s["decklist"]] if s.get("decklist") else []
    out = []
    for d in items:
        if not isinstance(d, dict) or not (d.get("pokemon") or d.get("trainer")):
            continue
        en = [x.lower() for x in d.get("energy") or []] or None
        out.append({"i": _builder(d), "e": en})
    return out


def api_entries(standings, multi):
    """API standings -> (entries in the raw format, {pid: lists})."""
    entries, lists = [], {}
    for s in standings:
        r = s.get("record") or {}
        w, l, t = r.get("wins"), r.get("losses"), r.get("ties")
        if multi:
            dd = s.get("decks") or {}
            decks = [dd[k]["id"] for k in sorted(dd, key=int) if isinstance(dd[k], dict) and dd[k].get("id")] \
                if isinstance(dd, dict) else []
        else:
            d = s.get("deck")
            decks = [d["id"]] if isinstance(d, dict) and d.get("id") else []
        dl = _deck_lists(s, multi)
        entries.append({
            "pid": s["player"], "name": s.get("name"), "country": s.get("country"),
            "place": s.get("placing"), "points": 3 * w + t if w is not None and t is not None else None,
            "w": w, "l": l, "t": t, "drop": bool(s.get("drop")), "decks": decks, "has_list": bool(dl),
        })
        if dl:
            lists[s["player"]] = dl
    if not entries:
        raise ParseError("standings: 0 rows")
    # The HTML order: placed players by place, then the others (the API lists the unplaced first).
    entries.sort(key=lambda e: (e["place"] is None, e["place"] or 0))
    return entries, lists


def api_rounds(pairings, det):
    """API pairings -> raw rounds [{n, kind, name, matches}]. kind: "swiss" for SWISS phases, else "top".
    winner: player id, 0 = tie, -1 = double loss (2 players) or missed round (1 player)."""
    kind_of = {p["phase"]: ("swiss" if p.get("type") == "SWISS" else "top") for p in det.get("phases") or []}
    rounds = {}
    for k, q in enumerate(pairings):
        n, a, b, w = q["round"], q.get("player1"), q.get("player2"), q.get("winner")
        kind = kind_of.get(q.get("phase"), "swiss")
        rd = rounds.setdefault(n, {"n": n, "kind": kind, "name": str(n) if kind == "swiss" else "Top Cut", "matches": []})
        special, winner = None, w
        if b is None:
            special, winner = ("bye", a) if w == a else ("missed", None)
        elif w == 0:
            winner = "tie"
        elif w == -1:
            special, winner = "double_loss", None
        games = q.get("games") or {}
        ga = sum(1 for g in games.values() if g.get("winner") == a) if games else None
        gb = sum(1 for g in games.values() if g.get("winner") == b) if games and b else None
        rd["matches"].append({
            "id": q.get("match") or f"{n}-{q.get('table') or k}", "slot": q.get("match"),
            "a": a, "b": b, "winner": winner, "ga": ga, "gb": gb, "special": special,
            "done": w is not None,
        })
    if not rounds:
        raise ParseError("pairings: 0 matches")
    return [rounds[n] for n in sorted(rounds)]


def is_current(lists_value):
    """True when a stored decklist value has the current format (objects with energy), not old code strings."""
    return isinstance(lists_value, list) and all(isinstance(x, dict) for x in lists_value)


def _queue(data, index, tid, pids):
    have = set(load(os.path.join(data, "decklists", f"{tid}.json"), {}))
    q = index["decklists"].setdefault(tid, [])
    extra = [p for p in pids if p not in have and p not in q]
    q.extend(extra)
    if not q:
        del index["decklists"][tid]
    return len(extra)


def queue_more_places(data, index, since):
    """When the decklist rule changed since an event was queued, queue the lists the new rule adds (events of the
    current set only). index["done"][tid]["rule"] = the rule already queued for that event."""
    n = 0
    for tid, info in index["done"].items():
        if info.get("rule") == DECKLIST_RULE:
            continue
        if info["date"][:10] >= since:
            raw = load(os.path.join(data, info["path"]), None)
            if not raw:
                continue
            n += _queue(data, index, tid, decklist_pids(raw))
        info["rule"] = DECKLIST_RULE
    return n


def queue_below_cut(data, index, today):
    """R11b: decks of the last BELOW_CUT_DAYS days (R25: the longest adaptive window; was 7 days) with BELOW_CUT_SHARE % or more of all decks and no top player (W > L, placed,
    single-deck event): queue the list of the deck's best-placed player (place / players, then place, then newer).
    Share as in build_db.py: every deck of an entry counts (multi-deck entries count once per deck)."""
    lo = (date.fromisoformat(today) - timedelta(days=BELOW_CUT_DAYS)).isoformat()
    count, top, best = {}, set(), {}
    for tid, info in index["done"].items():
        if info["date"][:10] <= lo:
            continue
        raw = load(os.path.join(data, info["path"]), None)
        if not raw:
            continue
        for e in raw["entries"]:
            for a in e["decks"]:
                count[a] = count.get(a, 0) + 1
            if raw["multi_deck"] or not e["decks"] or e["place"] is None or not e["has_list"]:
                continue
            a = e["decks"][0]
            if e["w"] > e["l"]:
                top.add(a)
            key = (e["place"] / raw["players"], e["place"], -int(raw["date"][:10].replace("-", "")))
            if a not in best or key < best[a][0]:
                best[a] = (key, tid, e["pid"])
    total = sum(count.values()) or 1
    n = 0
    for a, (key, tid, pid) in sorted(best.items()):
        if a not in top and 100 * count[a] / total >= BELOW_CUT_SHARE:
            n += _queue(data, index, tid, [pid])
    return n


def queue_old_format(data, index):
    """Add stored decklists in the old format (code strings, no energy) to the fetch queue again."""
    n = 0
    for dpath in sorted(glob.glob(os.path.join(data, "decklists", "*.json"))):
        tid = os.path.basename(dpath)[:-5]
        old = [pid for pid, v in load(dpath, {}).items() if not is_current(v)]
        if old:
            q = index["decklists"].setdefault(tid, [])
            q[:0] = [p for p in old if p not in q]
            n += len(old)
    return n


# ---------------------------------------------------------------- tournament assembly

def fetch_tournament(f, item, set_code, api):
    """Fetch 1 tournament from the API (3 calls). Returns (raw dict, {pid: lists}, None) or (None, None, skip reason).
    api = the API id (the 24-hex id; the list page can show a short name id instead, for example "pmpt53")."""
    tid = item["id"]
    det = f.json(f"/tournaments/{api}/details")
    skip = details_skip(det)
    if skip:
        return None, None, f"rules: {skip}"
    multi = bool(det.get("multideck"))
    entries, lists = api_entries(f.json(f"/tournaments/{api}/standings"), multi)
    if not any(e["decks"] for e in entries):
        # No archetypes and no decklists: nothing for share, win rate or lists. Skipped (like special rules), with a
        # warning in the run summary.
        print(f"::warning title=No deck data::{tid} ({item.get('name', '')}): no decks in the standings; skipped")
        return None, None, "no deck data"
    rounds = api_rounds(f.json(f"/tournaments/{api}/pairings"), det)
    multi = multi or any(len(e["decks"]) > 1 for e in entries)
    raw = {
        "v": RAW_VERSION, "id": tid, "name": item["name"], "organizer": item["organizer"],
        "date": _iso(det.get("date")) or item["date"], "format": "STANDARD", "set": set_code, "multi_deck": multi,
        "players": len(entries), "fetched_at": now(), "entries": entries, "rounds": rounds,
    }
    if api != tid:
        raw["api_id"] = api
    return raw, lists, None


class ApiIds:
    """Short name ids ("pmpt53") -> the API id, by name and start time in the API list (1 call, only when needed)."""
    def __init__(self, f):
        self.f, self.rows = f, None

    def get(self, tid, name, when, players=None):
        """The same start time, and the same name or the same player count; exactly 1 hit, else None."""
        if HEX_ID.match(tid):
            return tid
        if self.rows is None:
            self.rows = self.f.json(f"/tournaments?game=POCKET&limit={LIST_SIZE}")
        hit = [x["id"] for x in self.rows if _iso(x.get("date")) == _iso(when)
               and ((x.get("name") or "").strip() == (name or "").strip() or (players and x.get("players") == players))]
        return hit[0] if len(hit) == 1 else None


def check(raw):
    """Standings record vs pairings, per player. Returns a short list of differences (warnings only)."""
    res = {e["pid"]: [0, 0, 0] for e in raw["entries"]}
    for r in raw["rounds"]:
        for m in r["matches"]:
            if m["special"] or not m["b"]:
                if m["special"] == "bye" and m["a"] in res:
                    res[m["a"]][0] += 1  # Limitless counts a bye as a win in the record
                elif m["special"] in ("missed", "double_loss", "single"):
                    for p in (m["a"], m["b"]):
                        if p in res:
                            res[p][1] += 1
                continue
            for p, o in ((m["a"], m["b"]), (m["b"], m["a"])):
                if p not in res:
                    continue
                if m["winner"] == "tie":
                    res[p][2] += 1
                elif m["winner"] == p:
                    res[p][0] += 1
                elif m["winner"] == o:
                    res[p][1] += 1
    diff = [f"{e['pid']} {e['w']}-{e['l']}-{e['t']} vs {'-'.join(map(str, res[e['pid']]))}"
            for e in raw["entries"] if e["w"] is not None and [e["w"], e["l"], e["t"]] != res[e["pid"]]]
    return diff


# ---------------------------------------------------------------- run

def now():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def load(path, default):
    if os.path.exists(path):
        with open(path, encoding="utf8") as fh:
            return json.load(fh)
    return default


def save(path, obj, indent=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf8") as fh:
        json.dump(obj, fh, ensure_ascii=False, indent=indent, separators=None if indent else (",", ":"))
        fh.write("\n")
    os.replace(tmp, path)


def coverage(raw):
    """[entries with a deck, entries]."""
    return [sum(1 for e in raw["entries"] if e["decks"]), len(raw["entries"])]


def low(cov):
    return cov[1] and cov[0] < RECHECK_SHARE * cov[1]


def _hours(a, b):
    return (datetime.fromisoformat(b.replace("Z", "+00:00")) - datetime.fromisoformat(a.replace("Z", "+00:00"))).total_seconds() / 3600


def store(data, index, ipath, raw, lists, api, stats):
    """Write a fetched event: raw file, index["done"], decklists of the decklist rule (merged with the stored ones)."""
    path = os.path.join(data, "raw", raw["date"][:4], raw["date"][5:7], f"{raw['id']}.json")
    save(path, raw)
    old = index["done"].get(raw["id"], {})
    index["done"][raw["id"]] = {"date": raw["date"], "path": os.path.relpath(path, data),
                                "players": raw["players"], "rule": DECKLIST_RULE}
    if api != raw["id"]:
        index["done"][raw["id"]]["api"] = api
    if old.get("lowcov"):
        index["done"][raw["id"]]["lowcov"] = old["lowcov"]
    # The API standings hold every list: keep those of the decklist rule (no extra calls).
    keep = {pid: lists[pid] for pid in decklist_pids(raw) if pid in lists}
    if keep:
        dpath = os.path.join(data, "decklists", f"{raw['id']}.json")
        save(dpath, {**load(dpath, {}), **keep}, indent=0)
        stats["decklists"] += len(keep)
        stats["decks"] += sum(len(v) for v in keep.values())
        stats["with_energy"] += sum(1 for v in keep.values() for d in v if d["e"])
    save(ipath, index, indent=1)


def recheck(data, index, ipath, f, sets, stats):
    """R110: fetch low-coverage and "no deck data" events again (see RECHECK_SHARE)."""
    rc, t = index.setdefault("recheck", {}), now()
    # Done events fetched in the last RECHECK_FOR_H hours with low coverage (also events fetched before R110).
    for tid, info in index["done"].items():
        if tid in rc or info.get("lowcov") or info["date"][:10] < (date.fromisoformat(t[:10]) - timedelta(days=4)).isoformat():
            continue
        raw = load(os.path.join(data, info["path"]), None)
        if raw and _hours(raw["fetched_at"], t) < RECHECK_FOR_H and low(coverage(raw)):
            rc[tid] = {"first": raw["fetched_at"], "last": raw["fetched_at"], "cov": coverage(raw)}
    for tid in sorted(rc, key=lambda k: rc[k]["first"]):
        r = rc[tid]
        if _hours(r["last"], t) < RECHECK_EVERY_H and _hours(r["first"], t) < RECHECK_FOR_H:
            continue
        info = index["done"].get(tid)
        raw0 = load(os.path.join(data, info["path"]), None) if info else None
        item = r.get("item") or ({"id": tid, "name": raw0["name"], "organizer": raw0["organizer"], "date": raw0["date"]}
                                 if raw0 else None)
        if not item:
            del rc[tid]
            continue
        if _hours(r["first"], t) >= RECHECK_FOR_H:
            if info and low(r["cov"]):
                info["lowcov"] = r["cov"]
            print(f"  recheck end {tid}: {r['cov'][0]} of {r['cov'][1]} entries with a deck after {RECHECK_FOR_H} h"
                  f"{' (still low)' if low(r['cov']) else ''}: {item['name']}")
            del rc[tid]
            save(ipath, index, indent=1)
            continue
        api = (info or {}).get("api") or (raw0 or {}).get("api_id") or r.get("api") or tid
        ev_set = (raw0 or {}).get("set") or current_set(sets, item["date"][:10])["code"]
        raw, lists, reason = fetch_tournament(f, item, ev_set, api)
        r["last"] = t
        if raw is None:
            print(f"  recheck {tid}: still {reason}")
        else:
            cov = coverage(raw)
            if not raw0 or cov[0] > r["cov"][0]:
                if raw0:
                    raw["fetched_at"], raw["refetched_at"] = raw0["fetched_at"], t   # keep the first fetch time
                store(data, index, ipath, raw, lists, api, stats)
                index["skipped"].pop(tid, None)
                if not raw0:
                    stats["new"] += 1
            print(f"  recheck {tid}: {cov[0]} of {cov[1]} entries with a deck (before {r['cov'][0]} of {r['cov'][1]})"
                  f"{'; kept the new file' if not raw0 or cov[0] > r['cov'][0] else ''}: {item['name']}")
            r["cov"] = max(cov, r["cov"]) if raw0 else cov
            if not low(r["cov"]):
                del rc[tid]
        save(ipath, index, indent=1)


def run(args):
    data = args.data
    ipath = os.path.join(data, "index.json")
    index = load(ipath, {"done": {}, "skipped": {}, "decklists": {}})
    f = Fetcher(args.max_requests)
    stats = {"new": 0, "skipped": 0, "decklists": 0, "decks": 0, "with_energy": 0, "warnings": 0}
    try:
        old = load(os.path.join(data, "sets.json"), None)
        age_h = (datetime.now(timezone.utc) - datetime.fromisoformat(old["updated"].replace("Z", "+00:00"))
                 ).total_seconds() / 3600 if old and old.get("updated") else None
        if age_h is not None and age_h < SETS_EVERY_H:
            sets = old["sets"]   # Nov 30, 2026: the set list changes about once a month; read it every SETS_EVERY_H h
        else:
            sets = parse_sets(f.get(SETS_URL))
        cur = current_set(sets, now()[:10])
        if sets is not (old or {}).get("sets"):
            save(os.path.join(data, "sets.json"), {"updated": now(), "current": cur["code"], "sets": sets}, indent=1)
        # R15 (Nov 13, 2026): in the first week of a new set, also look 7 days back, so old-set events that started
        # before the release and ended after it are still fetched (they keep the old set: ev_set below).
        since = args.since or min(cur["release"], (date.fromisoformat(now()[:10]) - timedelta(days=WINDOW_DAYS)).isoformat())
        print(f"current set: {cur['code']} {cur['name']} (released {cur['release']}); since {since}")
        items = parse_list(f.get(f"/tournaments/completed?game=POCKET&format=STANDARD&platform=all&type=all&show={LIST_SIZE}"))
        todo = [it for it in reversed(items)  # oldest first, so a capped run leaves the newest for later
                if it["id"] not in index["done"] and it["id"] not in index["skipped"]
                and it["date"][:10] >= since]
        print(f"list: {len(items)} tournaments, {len(todo)} new since {since}")
        if items and items[-1]["date"][:10] > since:
            print(f"  warning: the list starts at {items[-1]['date'][:10]}, after {since}; raise LIST_SIZE to reach older events")
        ids = ApiIds(f)
        for it in todo:
            if it["players"] < MIN_PLAYERS:
                index["skipped"][it["id"]] = f"players: {it['players']}"
                stats["skipped"] += 1
                continue
            # Set = the newest set released on or before the event day (events of an older window keep their set).
            ev_set = current_set(sets, it["date"][:10])["code"]
            api = ids.get(it["id"], it["name"], it["date"], it["players"])
            if not api:
                print(f"  warning: no API id for {it['id']} ({it['name']}); the next run tries again")
                continue
            raw, lists, reason = fetch_tournament(f, it, ev_set, api)
            if reason:
                index["skipped"][it["id"]] = reason
                stats["skipped"] += 1
                print(f"  skip {it['id']} ({reason}): {it['name']}")
                if reason == "no deck data":   # R110: the lists can come later
                    index.setdefault("recheck", {})[it["id"]] = {
                        "first": now(), "last": now(), "cov": [0, it["players"]], "api": api,
                        "item": {k: it[k] for k in ("id", "name", "organizer", "date")}}
                continue
            diff = check(raw)
            if diff:
                stats["warnings"] += 1
                print(f"  warning {it['id']}: {len(diff)} records differ from pairings, e.g. {diff[:3]}")
            store(data, index, ipath, raw, lists, api, stats)
            stats["new"] += 1
            cov = coverage(raw)
            if low(cov):   # R110
                index.setdefault("recheck", {})[raw["id"]] = {"first": raw["fetched_at"], "last": raw["fetched_at"], "cov": cov}
                save(ipath, index, indent=1)
            print(f"  ok {raw['id']} {raw['date'][:10]} {raw['players']}p {len(raw['rounds'])} rounds"
                  f"{' multi-deck' if raw['multi_deck'] else ''}{f' (decks for {cov[0]} of {cov[1]}: fetched again later)' if low(cov) else ''}: {raw['name']}")
        recheck(data, index, ipath, f, sets, stats)   # R110
        # Decklists. Old-format lists (no energy) are fetched again.
        n_more = queue_more_places(data, index, cur["release"])
        if n_more:
            print(f"{n_more} more decklists queued (decklist rule {DECKLIST_RULE}: every player with a list in single-deck events, dropped players too)")
        n_bc = queue_below_cut(data, index, now()[:10])
        if n_bc:
            print(f"{n_bc} below-the-cut decklists queued (decks with {BELOW_CUT_SHARE} % or more and no top player)")
        n_old = queue_old_format(data, index)
        if n_old:
            print(f"{n_old} stored decklists have the old format (no energy); fetching them again")
        # Queued lists (a rule change, below the cut, old format): 1 standings call per event gives all its lists.
        for tid in sorted(index["decklists"], key=lambda t: index["done"].get(t, {}).get("date", ""), reverse=True):
            info = index["done"].get(tid)
            raw = load(os.path.join(data, info["path"]), None) if info else None
            api = (info or {}).get("api") or (raw or {}).get("api_id") or \
                (ids.get(tid, raw["name"], raw["date"], raw["players"]) if raw else None)
            if not api:
                print(f"  warning: no API id for the queued lists of {tid}; dropped from the queue")
                del index["decklists"][tid]
                continue
            dpath = os.path.join(data, "decklists", f"{tid}.json")
            lists = load(dpath, {})
            _, got = api_entries(f.json(f"/tournaments/{api}/standings"), bool(raw and raw["multi_deck"]))
            for pid in index["decklists"][tid]:
                if not is_current(lists.get(pid)):
                    decks = got.get(pid, [])
                    if not decks:
                        print(f"  warning: no list for {tid}/{pid}")
                    lists[pid] = decks
                    stats["decklists"] += 1
                    stats["with_energy"] += sum(1 for d in decks if d["e"])
                    stats["decks"] += len(decks)
            save(dpath, lists, indent=0)
            del index["decklists"][tid]
            save(ipath, index, indent=1)
    except Budget:
        print(f"request cap reached ({args.max_requests}); the next run continues")
    finally:
        save(ipath, index, indent=1)
        left = sum(len(v) for v in index["decklists"].values())
        print(f"requests: {f.count}, new tournaments: {stats['new']}, skipped: {stats['skipped']}, "
              f"decklists: {stats['decklists']} players / {stats['decks']} decks, {stats['with_energy']} with energy "
              f"(waiting: {left}), record warnings: {stats['warnings']}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["run"])
    ap.add_argument("--since", default=None, help="first tournament date (YYYY-MM-DD); default: release of the current set")
    ap.add_argument("--max-requests", type=int, default=400)
    ap.add_argument("--data", default="data")
    args = ap.parse_args()
    try:
        run(args)
    except ParseError as e:
        print(f"PARSE ERROR: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
