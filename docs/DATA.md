# Pocket Meta QR — data spec

Status: draft 1 (Nov 8, 2026). Based on the probe of Nov 8, 2026 (branch `probe-results`).

We build our own tournament database from Limitless Play pages. We compute share, players, win rate
and matchups ourselves. We do not use the numbers on the Limitless deck table (`/decks?game=pocket`).

## 1. Sources

Base URL: `https://play.limitlesstcg.com`.

**Since Nov 30, 2026 the tournament data comes from the Limitless public API** (`/api`, docs:
https://docs.limitlesstcg.com/developer; no key needed; limit **50 calls per 5 minutes**, read from the `ratelimit`
response header). Per new tournament: 3 calls, paced 6.5 s apart:

| API call | Data we read |
|---|---|
| `/api/tournaments/<id>/details` | `date`, `multideck`, `phases` (`type` SWISS = Swiss, else top cut), `specialRules` (skip: "special rules"), `bannedCards` (skip: "suspended cards") |
| `/api/tournaments/<id>/standings` | per player: `player` (pid), `name`, `country`, `placing` (null = not placed), `record` {wins, losses, ties}, `drop`, `deck.id` (single-deck) or `decks` {"1": {id}, ...} (multi-deck), and the **decklist**: `decklist` {pokemon, trainer, energy} or `decklists` {"1": ..., "2": ...}. The builder code is made from it (same code as the decklist page's builder link) |
| `/api/tournaments/<id>/pairings` | per match: `round`, `phase`, `player1`, `player2` (missing = bye / missed round), `winner` (pid; 0 = tie; -1 = double loss, or missed round with 1 player), `match` (top-cut slot), `games` |
| `/api/tournaments?game=POCKET` | only to find the API id of an event that the list page shows with a short name id (for example `pmpt53` -> `6b0473a6…`): same start time and the same name or player count. Stored in `index.json` `done[tid].api` and the raw file's `api_id` |

Raw files keep the same format: `points` = 3 × W + T (true for every stored event); match `id` = the top-cut slot or
`<round>-<table>`. Checked Nov 30, 2026 against the HTML data of 5 stored events (708 players, 2,129 matches, 237
lists, 2 multi-deck): the same places, records, decks, lists (builder codes byte for byte), energy and matches; 1
difference: a dropped player of a multi-deck event has no deck in the API (the HTML page showed one).
The HTML list page stays the selector of **completed Standard** events (the API list has no format: `format` is
null for Pocket, and custom-format events are in it). The set list page is read once every 6 hours.

The HTML pages below were the source until Nov 29, 2026 (kept for history):

| Page | Path | Data we read |
|---|---|---|
| Set list | `https://pocket.limitlesstcg.com/cards` (other host) | 4 text lines per set: name, code, release date (`29 Oct 26`), card count. Same method as `update_sets_index()` in `tcg-deck-analyzer` |
| Tournament list | `/tournaments/completed?game=POCKET&format=STANDARD&platform=all&type=all&show=N` | `table.completed-tournaments` rows: `data-date` (ISO UTC), `data-name`, `data-organizer`, `data-format`, `data-players`, `data-winner`; tournament ID from the `/tournament/<tid>/standings` link |
| Details | `/tournament/<tid>/details` | date `[data-time]` (epoch ms); format text `Standard format` or `Standard format (multi-deck)`; full page text (rules check) |
| Standings | `/tournament/<tid>/standings` | `table.striped` rows: `data-placing` (missing for dropped players), player ID (`/player/<pid>` link), name, points, record `W - L - T`, `drop`, archetype links `/metagame/<archetype>` (1, or 2+ in multi-deck events), decklist link |
| Pairings, Swiss | `/tournament/<tid>/pairings?round=N` | `tr[data-match]`: `data-match`, `data-winner` (player ID; `0` = tie; `-1` = no winner), both player IDs, game scores; special rows `bye`, `missed round` |
| Pairings, top cut | the last round link (name "Top Cut", "Time to Win", ...) | `div.bracket-match`: `data-match`, `data-slot` (`T32-1` ... `T2-1`), `.live-bracket-player[data-id]`, class `winner`, game score per player |
| Decklist | `/tournament/<tid>/player/<pid>/decklist` | 1 `div.pocket-dl` per deck (multi-deck pages have several), each with the `my.limitlesstcg.com/builder/?i=<code>` link (20 cards, no energy; format in `common.mjs` `parseBuilderParam()`) and, only in some events, `div.decklist-pocket-energy` (img `alt` = energy type). No energy block = energy unknown |

The round links come from the pairings page itself. The last link is the top cut when the page has
`div.bracket-match` and no `tr[data-match]`.

## 2. Scope

- Game Pokémon TCG Pocket, format Standard (`format=STANDARD` in the list URL).
- Skip a tournament (decision Nov 8, 2026: these are not Standard events, keep the rule as it is) when its details text has "special rules", "suspended card(s)" (same rule as
  `tcg-deck-analyzer`), or when it has fewer than 8 players. Also skipped (Nov 14, 2026): a tournament whose
  standings have no deck column (the organizer did not track decks: no archetypes, no lists); index reason "no deck
  data", and the run shows a warning with the tournament id. A standings table without name or record still stops
  the run (a layout change).
- **Fetch again (R110, Dec 17, 2026; `RECHECK_*` in scrape.py):** an event where fewer than 50 % of the entries have a
  deck (the lists are not public yet, or only a few players gave one), and a "no deck data" event, are fetched again
  every 6 h for 48 h after the first fetch (`index.json` `recheck`). The new raw file is kept when it has more entries
  with a deck (`fetched_at` stays the first fetch, `refetched_at` = the new one); new decklists are added to the stored
  ones. A "no deck data" event that gets decks becomes a normal event. After 48 h a done event still under 50 % gets
  `index.json` `done[tid].lowcov = [with a deck, entries]`.
- Keep multi-deck tournaments, with the flag `multi_deck: true` (see 4.4).
- Top player (decision Nov 14, 2026, request R23): **W − L >= 2** (`TOP_MIN_NET` in export.py; R22 also had "or a
  place in the top 25 %", now `TOP_PCT = 0`). Decks without a top player: "close" (`bc: 2`, its best finish with
  W > L) or "below the cut" (`bc: 1`). Until Nov 29 the scraper fetched every decklist with W > L or a top-25 % place
  (rule `wl2`).
- Lists (R86, Dec 7, 2026, owner): **every stored list is list material** (export.py core = all stored lists). The deck
  rows also hold the dropped players (place `null`, `pl` "– of N"); rows sort by the page's ranks (Master, Ultra,
  Great, Poké; placed before dropped in a rank); lists and versions: top player first, then a winning record (W > L),
  then the counts. A list's representative finish is a placed one when the version has one. Check in every build:
  `fin` + `fo` = `na` for every single-deck list. See DATA_CONTRACT v33.
- Decklists (Dec 7, 2026, owner, rule `all2`): in single-deck events also the players who **dropped** (Limitless gives
  them no place; 403 of 745 players in the 7 single-deck events of Nov 30 - Dec 5: 32 % left in the first half of the
  Swiss rounds, 61 % in the second half, 5 % after the last Swiss round; 91 % with W <= L). Only for `na` / `ra` / `nl`
  (the same players as the deck win rate). Core lists need a place (export.py), so energy votes, Latest Events and
  samples do not change. Backfill: 2,513 lists in 44 events, 1 API standings call per event.
- Decklists (request R46, Nov 29, 2026, rule `all1`): in single-deck events, **every placed player with a public
  list (any record)**, for `na` / `ra` (players with exactly a list, and their record from the pairings: real matches,
  no mirrors) and `nl` (players of the deck with a stored list). The backfill of the current set's events was queued
  once (4,124 pages). Multi-deck events: no change. export.py uses only the **core** lists for the energy votes, the
  Latest Events entries and the art samples, so these did not change: core = a multi-deck event, or W > L, or a place
  in the top 25 %, or a list stored before R46 (`data/lists_pre_r46.json`, 138 lists: the fixed top 16 before Nov 9 and
  the below-the-cut picks), or the deck's `bc: 1` list. Note: a `bc: 1` deck takes its best-placed list of any record,
  so with all lists a deck that was a `nolist` row can get a `bc: 1` list (before, only when the below-the-cut queue
  had fetched it).
- Deck stats (request R24, Nov 15, 2026): `site/stats.json`: 7-day trend (build_db.py windows `7d@<day>`), matchups
  against the top 10 decks (10+ games), card usage of the top players (1 card = same name and text).
- Decklists (decision Nov 11, 2026, request R11): in single-deck events, every placed player with a **winning
  record (W > L; ties count neither way)** = a "top player" (index rule `wl1`; on the switch, the extra lists of the
  current set were queued once: 622 pages). Multi-deck events keep the top-25 % rule below (their lists are only used
  for energy votes). Plus "below the cut": for each deck with 0.1 % share or more of the 7-day window and no top
  player there, the list of its best-placed player (single-deck events). Lists already stored stay.
- Decklists before Nov 11 (decision Nov 9, 2026): the best places of each tournament, **top 25 % of the players, at least 8,
  at most 32** (12-33 players: 8; 100: 25; 128 or more: 32). Before Nov 9 it was a fixed top 16; those lists
  stay, and the extra places were fetched once. The other entries keep their archetype(s) and results, but no cards.
  Compared on the 34 C1 events: +46 % requests for about 2x the decks with 20 usable finishes (a fixed top 32
  needs +93 % for a little more).
- Current set: the newest set (not a promo set) with a release date of today or earlier. Each run reads
  the set list, so the set name changes automatically. Each tournament gets the set that was
  current on its day.
- New set day (user decision Nov 13, 2026; replaces request R15's hold rule): no special rule. The 7-day window holds
  the tournaments of the last 7 days of all sets, so the old set's events leave it day by day; the set name is the
  newest set that Limitless lists. In the first week of a new set the scraper also looks 7 days back, so old-set
  events that ended after the release are still fetched.
- Backfill: from the release of the current set (C1 Dual Fusion, 2026-10-29). About 40 tournaments.
  `--since YYYY-MM-DD` overrides the start date.

## 3. Storage

```text
data/raw/YYYY/MM/<tid>.json     # 1 file per tournament. Written when the tournament is complete (R110: again in
                                # the first 48 h when it had decks for fewer than 50 % of the entries).
                                # Source of truth. Never edited by hand.
data/decklists/<tid>.json       # {pid: [{"i": code, "e": ["lightning"] | null}, ...]} 1 object per deck.
                                # Cached forever. Old format (code strings, no energy) is fetched again.
data/index.json                 # tids done, tids skipped (with reason), decklists still to fetch
data/sets.json                  # set list from the last run + the current set code
data/meta.db                    # SQLite, BUILT from raw/ + decklists/ in each run. Not edited.
site/*.json                     # small files for the page, built from meta.db
```

A parser fix needs only a rebuild of `meta.db`, not a new fetch. Raw HTML is not stored.

### 3.1 Raw tournament file

```json
{
  "v": 1,
  "id": "6aeebbdae99f3235a75e2b7f",
  "name": "The Dark League Tournament | CARD PRIZES",
  "organizer": "The Dark League",
  "date": "2026-11-07T18:00:00Z",
  "format": "STANDARD",
  "set": "C1",
  "multi_deck": false,
  "players": 128,
  "fetched_at": "2026-11-08T13:38:52Z",
  "entries": [
    { "pid": "de_leon", "name": "De_Leon", "country": "PH", "place": 1, "points": 31,
      "w": 10, "l": 2, "t": 1, "drop": false,
      "decks": ["magnezone-b1a-miraidon-ex-b3a"], "has_list": true }
  ],
  "rounds": [
    { "n": 1, "kind": "swiss", "matches": [
      { "id": "6aefd8dbc931f53978d95f8c", "a": "sindarma", "b": "squallrush",
        "winner": "sindarma", "ga": 1, "gb": 0, "special": null } ] },
    { "n": 9, "kind": "top", "name": "Top Cut", "matches": [
      { "id": "...", "slot": "T32-1", "a": "luksa", "b": null, "winner": "luksa", "special": "bye" } ] }
  ]
}
```

- `winner`: a player ID, `"tie"`, or `null` (no winner: both lost, both missed, ...).
- `special`: `null`, `"bye"`, `"missed"` (missed round), or `"double_loss"`.
- `place`: `null` for players without `data-placing` (dropped players).

## 4. Definitions

### 4.1 Archetype
The `/metagame/<archetype>` slug from the standings, for example `magnezone-b1a-miraidon-ex-b3a`.
The display name comes from the deck table / archetype page (later).

### 4.2 Share and players
- Since Dec 13, 2026 (R106, owner): **single-deck tournaments only**, 1 deck per entry (the same entries as the win
  rate, the deck lists and the daily `dy`). Multi-deck events stay in the database (raw data, card images, energy votes)
  but count for no number of the deck table.
- `players(A)` = entries of single-deck tournaments that have archetype A, in the window.
- `share(A)` = `players(A) / entries of single-deck tournaments with an archetype`, in the window (adds up to 100 %).
- Until Dec 13, 2026: multi-deck events counted too (an entry with decks [A, B] counted 1 for A and 1 for B).

### 4.3 Win rate and matchups
- Unit: matches (Swiss and top cut).
- `win rate(A) = (W + 0.5·T) / (W + L + T) · 100`.
- Byes, missed rounds, double losses: not counted.
- Mirror matches (A vs A): not counted in the win rate of A. They are shown in the matchup table only.
- Matchup `A vs B` = matches where one player had A and the other had B.
- Records come from the pairings, not from the standings record text. The standings record is kept
  as a check (the two must agree, except for byes and missed rounds).

### 4.4 Multi-deck tournaments (decision Nov 8, 2026: option A)
The pairings do not say which deck a player used in a match. Thus:
- Used for: share, player counts, decklists.
- Not used for: win rate, matchups.
- Detection: details text "(multi-deck)", or more than 1 archetype link in a standings row, or more
  than 1 builder code on a decklist page.

### 4.5 Energy
- From the decklist page when the event shows it (`e`). Not every event shows it (about 60 % of decks).
- Else (decision Nov 9, 2026) the most common energy shown by Limitless on the other decklist pages of the same
  archetype in the current set (multi-deck pages: the list that matches the deck name).
- Else from the attack costs of the first named Pokémon (the second only when the first needs no colored energy).
  The old rule also added the second named "ex"; that was wrong for support Pokémon (Dedenne ex Indeedee ex:
  lightning, not lightning + psychic).
- Checked on the 593 lists with known energy (Nov 9): vote 99.6 % correct where a vote exists; vote + attack-cost
  fallback 99.2 %; the old attack-cost rule alone 98.0 %.

### 4.6 Windows
- Set: tournaments with `set` = the current set code (for example `C1`), see section 2.
- Last 7 days (`7d`) and last 3 days (`3d`): the days up to the build day, all sets (decision Nov 13, 2026: on a
  new set day the old set's events leave the window day by day).
- **The page uses the adaptive window** (request R25, user decisions Nov 15, 2026; `pipeline/window.py`; window name
  `adaptive` in meta.db): 7, 14 or 21 days (R109, Dec 15, 2026; was 7, 10 or 14) up to the build day, counted on complete days (the length changes only
  at midnight UTC); R87 (Dec 8, 2026): from day 8 of a set the length only grows (7 -> 14 -> 21) when the current
  length has fewer than 1,750 single-deck players (was: the first length with 1,500, 1,800 to get shorter); days 1-7:
  since the release. Never before the current set's release, and the release day itself still shows the old set
  (window up to the day before; data.json `nx`); the new set shows from the next day 00:00 UTC once it has 1 finished
  single-deck event. An event's set = the newest set released on or before its day (build_db.py, at build time). Deck table, share, win rate, the shown
  lists, events and stats all use it. Before: the last 7 days (Nov 9 decision; all sets since Nov 13).
  R110 (owner, Dec 17, 2026): the rule counts the players with a known deck
  (`tournaments.known`), so an event with decks for 3 of 91 players adds 3. `ad@<day>` = the adaptive window of an earlier day (stats.json trend). The scraper's below-the-cut queue looks 21
  days back (the longest window).
- A deck is shown when its share in the window is 0.5 % or more (max 40).
- "Show more decks" (decision Nov 11, request R9): the decks with 0.2 % <= share < 0.5 % that have at least 1 list
  go to `more.json` (same deck format, loaded on tap), with their lists in `v/` and their cards in `search.json`.
  `data.json` only gets the count (`more`).
- Top players (decision Nov 11, request R11): the shown lists, `nu`, `of`, `alt` and `search.json` use only finishes
  with a winning record (W > L). A deck without one gets its best-placed finish as its only list, flagged `bc`
  ("below the cut"; not a top player: `nu` = `of` = 0, no `alt`, not in `search.json`). The Latest Events tab keeps
  each event's top 25 % (8..32; 16 for events fetched before Nov 9).
- Decks without a list (decision Nov 11, request R10): a deck with no public single-deck list in the window keeps its
  rank place as a `nolist` entry (rank, players, share, win, name, art, energy) in `data.json` / `more.json`.
  Art and energy from its newest decklist in the set (any event), else from the slug and attack costs.
- Shown lists: up to 10 distinct lists from **all** the deck's finishes with a decklist in the window (in the 7-day
  window the median deck has about 8, the largest about 25), best relative place first.
- Lists (decision Nov 9, 2026, requests R1 + R2 of the UI chat): all finishes with a decklist are grouped first
  (best relative place first; a finish joins the first group whose representative, the group's best-placed
  finish, is 1 card swap or less away). The 10 groups with the most finishes are shown (tie: the better best
  place). Each shown list carries `alt`: its distinct 1-card changes, with count and best place.
- Lists since Nov 13, 2026 (request R17): each group is represented by its **most-played version** (exact 20 cards),
  not its best-placed finish: versions are read by finishes (high first), then win rate, then best place, and a
  version joins the first group within 1 card swap; groups are sorted by finishes, then win rate, then best place.
  Each list has `nx` (exact copies) and `rec` (their combined record); each `alt` has `rec`.
- Tweaks and show rule (decision Nov 13, 2026, request R18): a group holds versions up to 2 cards apart ("tweaks");
  after list 1 a group is shown only with 2+ top players, or 1 top player in the top 8 of a 32+ player event
  (`SHOW_MIN_PLAYERS`, `SHOW_TOP`, `SHOW_MIN_EVENT` in build.mjs); at most 10. Lists get `grec` and `fin` (all
  finishes with exactly the list, since Nov 14, request R19; top 5 before; each row with its `tid`/`pid`
  since request R20); tweaks get `k`, and `fin` with all their finishes (request R21).
- Each `alt` version also gets a QR code (decision Nov 9, request R5): the shown list - out + in, with the shown
  list's energy, and the record, event and day of its best finish. Checked before deploy like the lists' QRs.
- Card index for the search (decision Nov 9, request R6): `search.json` lists every card on the page with, per deck,
  the usual copies and the top players whose list has the card (all finishes in the window).
- Events tab (decision Nov 10, request R8): `events.json` lists the single-deck events of the 7-day window (multi-deck
  events left out); `t/<tid>.json` has each event's public lists in place order, with the same energy and QR rules.
- QR (decision Nov 12, request R12): each QR is written as packed bits `q` ("<n>:<base64>", row-major, MSB first),
  not as an SVG string: about 10x smaller (data.json + v/ + t/ + more.json: about 1.7 MB -> 0.5 MB). The deploy copy
  of the page is minified (terser + csso) by page.mjs.
- Section addresses (request R26, Nov 22, 2026): page.mjs writes `events/`, `packs/`, `limited/` (copies of the page
  with their own title, description, canonical and og tags, and `<meta name="pmq-routes" content="1"><base href="/">`
  first in `<head>`; index.html gets the same 2 tags) and adds the 3 addresses to `sitemap.xml`. Only when the page
  source has the routing code (the text `pmq-routes`); else the output is the same as before R26.
- Findable sections (request R27, Nov 22, 2026): page.mjs writes the whole `sitemap.xml` (the 4 addresses, `<lastmod>` =
  build day; `/limited/` only while a Limited Battle is on: `static/limited.json`, else the page's `const LB`), fills
  the page's intro slot `<p class="seoi" id="seoi">` per copy from the build's data (top 3 decks; 3 newest events with
  32+ players and their winners; the 3 packs with the most cards of the shown lists; the Limited Battle name and
  dates), and sets `og:image` / `twitter:image` to `static/og-events.png` / `og-packs.png` (made by hand with
  `pipeline/og_sections.mjs`; make them again at a set release). `robots.txt` (static) already lists the sitemap.
- Search result texts (request R28, Nov 22, 2026): page.mjs sets in all 4 copies the `<title>` / `og:title` "topic
  (Mon YYYY) … | Pocket Meta QR" (the page's `RTITLES`; `/limited/`: the Limited Battle name while it is on), a data
  description of at most 160 characters (`description` / `og:description`; the fixed text only without data), the
  subtitle `h2.hsec` (the page's `RHEAD`), and JSON-LD: `WebSite` (with `alternateName`) on `/`, `BreadcrumbList`
  on each section.
- About page (request R29, Nov 22, 2026): when the page has the static FAQ section (`#abv`), page.mjs writes
  `about/index.html` (the section without `hidden`, its own title, description, subtitle, BreadcrumbList + FAQPage
  JSON-LD from the section's h4 / p pairs), sets the routes tag to `content="1 about"` in every copy and adds `/about/`
  to the sitemap. Without the section: the R26-R28 output.
- Shared code and deck pages (request R30, Nov 22, 2026): page.mjs writes the page's CSS to `app.<hash>.css` and the
  app script to `app.<hash>.js` (all copies use them; each copy about 40 KB; the previous build's 2 files are kept in
  the deploy from `cache/app/`). When the page has the deck code (`pmq-deck`): `decks/<id>/index.html` for every deck
  with a list (data.json + more.json `decks`), routes tag `content="1 about decks"`, the deck addresses in the
  sitemap, and `data/decks_seen.json` (committed by site.yml, about once a day): a deck that leaves the data keeps
  its page for 30 days (`on: 0`, in the sitemap), then up to 90 days with `noindex`, then the page and record go.
- Pack pages (request R31, Nov 22, 2026): when the page has the pack-route code (its RPACK check), page.mjs writes
  `packs/<pack id>/index.html` for every pack of the Packs view (not promo, set with a release): routes tag word
  `packs`, title, description, canonical, `og-packs.png`, subtitle, intro text (the pack's meta cards and their top
  decks) and BreadcrumbList; every pack address in the sitemap. The numbers are the page's `pkBuild`, in Node
  (`packBuild` in page.mjs; checked equal to the page for all packs).
- Deck texts and card pages (request R32, Nov 23, 2026): deck pages get a description with the numbers and the best
  matchup, and an intro with the most played list, best matchups, counters (stats.json `mu`, 10+ games), core (90%+)
  and flex (10%+) cards (`cu`, when `of` >= 3). Titles "… Deck List (Mon YYYY) – Pokémon TCG Pocket | Pocket Meta QR"
  (and the pack / card formulas) when the page has them. `h1.hsec` (or the old `h2`). When the page has the card-route
  code (RCARD, `/\bcards\b/`): `cards/<main print>/index.html` per card name of search.json (main print = most top
  players, then most decks), with the routes word `cards`, the `pmq-card` tag, title, description, intro (decks,
  copies, top players, % of all top players, packs) and BreadcrumbList; `data/cards_seen.json` keeps a card that leaves
  the lists 30 days (`on: 0`, not in the sitemap), then noindex to 90 days. Pages in the data use this build's numbers;
  the records (rewritten about once a day) are only for pages that left.
- Breakout decks (request R33, Nov 23, 2026): a deck under 0.2 % share with a top-8 finish (`BRK_PLACE`) at a
  single-deck event of the window with 128+ players (`BRK_PLAYERS`) goes to more.json with `brk`, and to the
  data.json `brk` list; its deck page starts with the result ("Entei ex won PMPT #52 (325 players, Nov 21) – a rare
  deck this week (0.04% of players).").
  Nov 27: top 4 (was top 8). Nov 29: also in the top 3 % of the field (place <= players / 32, `BRK_FIELD`) at 64+ players
  (`BRK_PLAYERS`, was 128): 1st or 2nd at 64+, 3rd-4th at 128+.
- Times (decision Nov 12, request R13): an event's `ts` = its Limitless start time; `at` = the raw file's
  `fetched_at` (when the scraper stored the finished tournament; raw files are written once, so it does not change; R110: a
  file fetched again keeps the first `fetched_at` and adds `refetched_at`).
  `changedAt` = the largest `at` of the window's tournaments; `latest` = the single-deck event with the largest `at`.
- Rank change (decision Nov 13, request R14): `rk0` = rank 24 h before the build, `nw` = first time in the list less than
  72 h ago (not in the first 72 h of a set). Both are computed from the tournaments' `fetched_at` ("the list as a build
  at time T would have made it"), see DATA_CONTRACT.md "Rank 24 h ago and NEW".
- Share links (decision Nov 13, request R16): `cards.json` maps card ids to in-game deck numbers; lists carry the
  `tid`/`pid` of their Limitless decklist; card images of every stored decklist stay on the site.
- Cards are compared by card id (set + number). Limitless decklists use 1 standard print per card (checked Nov 9:
  989 decklists, 361 card ids, no ☆/Crown print, no card with 2 prints of the same function); `build.mjs`
  reports a problem if a deck ever has 2 prints of the same card.

## 5. Fetch rules

- 1 request per 2 seconds or slower. One request at a time.
- `User-Agent: pocket-meta-qr/0.1 (+https://github.com/samy-baladram/pocket-meta-qr)`.
- Retry 2 times on HTTP 429 or 5xx, with backoff (10 s, 30 s). Then stop the run, keep what is done.
- A tournament is fetched only when it is complete (it is in the completed list) and not in
  `data/index.json`. Decklists are fetched once and kept forever.
- Cap per run: `MAX_REQUESTS` (default 400). The rest waits for the next run.
- The run fails when a parse finds 0 standings rows, or 0 matches in a round. This catches HTML
  changes before bad data goes live.

## 6. Requests per run (estimate)

About 3-10 new tournaments per day. Since Nov 30, 2026 (API): 3 calls per tournament (details, standings with all
decklists, pairings), so about 20-40 requests per day plus 1 list page per run. Until Nov 29 (HTML): details 1 +
standings 1 + pairings about 8 + 1 page per decklist (since R46 every placed player: about 100-300 per event).

Schedule (`.github/workflows/scrape.yml`): every hour at xx:23 UTC (every 6 hours until Nov 10, 2026: GitHub dropped
or delayed most scheduled runs, see the comment in scrape.yml). A run with nothing new makes 1 request (the
tournament list; the set list only every 6 hours). The backfill (about 40 tournaments, about 1,100 requests) needs about 3 runs
at the cap of 400.

Size: a raw tournament file is about 100 KB (128 players, 9 rounds). About 3 per day = about 110 MB per
year in git. Acceptable for now; if needed, old raw files can move to a release asset or be gzipped.

## 7. Open questions

- **Multi-deck decks on the page:** do decklists from multi-deck events go into the displayed lists
  (the 5 lists per deck on the QR page)? To discuss later. Until then, the build keeps the flag on
  each list so that the page can filter them.
- Display names and icons of archetypes: from the deck table, the archetype page, or our own rule.
- Top-cut matches are often Bo3 (game scores like 2-1). Count matches only (as now), or also games.
