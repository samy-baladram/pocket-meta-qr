# Pocket Meta QR — data contract (what the page reads)

Version: 43 (Dec 19, 2026). Written by the GitHub pipeline (`pipeline/build.mjs`) in the repo
`samy-baladram/pocket-meta-qr`. The page (`index.html`) loads these files by relative paths.
The pipeline never edits `index.html`: the UI is made in the Claude artifact, then copied to the repo.

Changes from version 1 (the artifact data of Nov 3, 2026):
- New: `summary` (top level) and `eg` (per list). The page can ignore them.
- Changed definitions: `share` adds up to 100 %; `win` excludes mirror matches and multi-deck events.
  Thus our numbers differ a little from the Limitless deck table (see "Definitions").
- `rank` can skip numbers in `decks`: a deck without a list in the window is not in `decks`. Since v12 it is in
  `nolist` (same file), so `decks` + `nolist` of `data.json` and `more.json` together have no gap.
- Version 43 (owner, Dec 19): **promo packs are not booster packs.** A promo card keeps its promo set as its pack
  (`"pb-024": ["pb-booster"]`, pack `{ "set": "pb", "name": "Promo-B", "img": "promo-b" }`; Promo-A cards: "Shop",
  "Missions", "Promo V3" ...; Promo-C: `pc-booster` "Promo-C", `img` null: no logo yet). The volume ("B Series Vol. 3")
  is not used: players look for the promo set, not the volume. The pack pages and the "packs that give the most cards"
  skip every promo set (page.mjs: `p?-`, before only pa / pb, so `pc-booster` had a pack page by mistake).
  Dec 20: promo sets (`pa`, `pb`, `pc`) always have `"release": null` in `packs.json` `sets` (PocketDecks 5.7.0 gave them
  dates; the page reads "no release" as "promo set").
- Version 42 (request R110 of the UI chat, owner Dec 17): **`events.json` `kn`** (new, optional): the players with a
  known deck, only when it is less than `players` (Limitless had decks for only some players; example: 3 of 91). The
  window rule (`MIN_PLAYERS`, `wd`, `bige`) counts **players with a known deck** only. `summary` is unchanged (all
  entries). The scraper fetches such events again for 48 h (DATA.md).
- Version 41 (request R109 of the UI chat, owner Dec 15): window steps **`[7, 14, 21]`** (was `[7, 10, 14]`): whole
  weeks, so every weekday counts the same number of times. `wd` can now be 21 (`wr` "late" when `wd` > 7, as before);
  `tr.wd`, `rk0` / `nw` use the same steps. No field changes. The rest of the rule is the same (see "Window").
- Version 40 (request R106 of the UI chat, owner Dec 13): **`count`, `share`, rank** (and everything made from them: the
  0.5 % / 0.2 % deck lists, `rk0` / `nw`, `stats.json` `tr`, `dy.sd`) count **single-deck events only**, 1 deck per
  entry (was: multi-deck events too, every deck of an entry). So a deck's `count` = the sum of its `stats.json` `dy.n`
  (checked: 55 of 55 decks), and the same entries as `win`, matchups and the lists. `summary` is unchanged (its
  `noMulti` part already had this rule). No field is new or removed.
- Version 39 (request R100 of the UI chat, owner Dec 12): `stats.json` **`ca`** (card usage of all players) on
  **every** deck with lists, not only on decks with no top player. `cu` is unchanged (top players only). See "stats.json".
- Version 38 (request R98 of the deck builder chat, owner Dec 12): decks with **no top player** (`bc: 1` and `bc: 2`)
  give their cards too. `search.json`: a 4th value `1` in their `decks` entries (= all players, not top players; adds 0
  to `u`); `stats.json`: **`ca`** (card usage of all players) on those decks. `cu` and the top-player numbers do not
  change. Both optional. See "search.json" and "stats.json".
- Version 37 (request R97 of the deck builder chat, Dec 12): `search.json` cards get **`eb`** (a Stage 2's Basic, for
  Rare Candy) and **`mt`** (the card names that the card's own text names). Both optional. See "search.json".
- Version 36 (request R94 of the deck builder chat, Dec 10): `search.json` cards get the card **kind** (`k`) and, for
  Pokémon, the stage (`st`), the pre-evolution name (`ef`), the type (`ty`) and `ex` / `mg` flags; Fossil Items
  get `fo: 1`. From the PocketDecks card data. search.json about +5.5 KB raw (+0.6 KB gzip). See "search.json".
- Version 35 (request R88 of the UI chat, Dec 8): `stats.json` `dy.ra` per deck: **every** entry of each day of the
  window (any record, placed or dropped), for the chart "Players each day, by result". `rs`, `m`, `u` stay. stats.json
  about +90 KB raw (+15 KB gzip). See "stats.json".
- Version 34 (request R87 of the UI chat, owner, Dec 8): **new set launch + one-way window.** (1) On a new set's
  release day R (UTC) the page still shows the OLD set (its window ends on R − 1) and `data.json` gets **`nx`**
  (see the table); the new set shows from R + 1 00:00 UTC (with its first finished single-deck event, as before). (2) The
  window length only grows in a set: 7 -> 10 -> 14 days at **1,750** players (was 1,500, with 1,800 to get shorter),
  checked from day 8 of the set. (3) An event's set comes from its day and the release list at build time. See "Window".
- Version 33 (request R86 of the UI chat, owner, Dec 7): **every stored list is list material.** Core (export.py) =
  every stored decklist (single-deck: any record, placed or **dropped**; multi-deck as before). The deck rows (lists,
  groups, versions, `alt`, `fin`, `fo`, energy votes, samples, `search.json`, `bc` decks) now also hold the players who
  dropped. Since Dec 3 they already held every **placed** finish of any record, so the new rows are the dropped ones.
  - **`null` place:** a dropped player's row in `fin` / `fo` (lists and `alt` entries) is `[null, players, w, l, t,
    "YYYY-MM-DD", "tid", "pid"]`. A list's or `alt` entry's `pl` can be `"– of 233"` (en dash; only when no finish of
    that version has a place; a placed finish is always preferred as the representative). Never Master, never "top 8".
  - **Complete rows:** for every single-deck list, `nx` finishes in `fin` (or the list's own finish when `fin` is
    absent: 1 row) + `fo` = **`na`** (the build checks it: 73 of 73 on Dec 7).
  - **Order:** rows (and so `fin`, `fo`) by the page's ranks: Master (W − L >= 3 and a top-8 place), Ultra (W − L >= 3),
    Great (W − L 1 or 2), Poké (W <= L); in a rank, placed rows first (place / players), then dropped rows. Versions and
    lists: a list with a top player first, then a list with a winning record (W > L), then the others; then the counts
    as before. So list 1 is never a losing list when the deck has a winning one.
  - **Top players** stay W − L >= 3 (place not needed): a dropped 5-1 counts.
  - Counts on Dec 7 (same data, before -> after): decks with a list 57 -> 60 (the 3 `nolist` rows now have a `bc: 1`
    list); lists 64 -> 73; `alt` 88 -> 145; `fin` rows 82 -> 96, `fo` rows 130 -> 236; rows with a `null` place 0 -> 277;
    top players (sum of `of`, decks with a top player) 141 -> 142 (Hoopa ex Mega Absol ex 7 -> 8); `bc` decks 25 -> 28;
    `search.json` cards 160 -> 166. Energy guesses (`eg`) use more votes: 22 Latest Events lists changed `eg`, 4 their
    energy; `events.json` entries are the same (they need a place).
  - Size: data.json 114.0 -> 157.3 KB (35.8 -> 46.7 KB gzip; mostly the `alt` QRs and `fo` rows), more.json 37.8 ->
    52.9 KB, v/ 9.8 -> 20.0 KB, search.json 26.5 -> 26.8 KB.
- Version 32 (owner, Dec 7): `na`, `ra` and `nl` also count the players who **dropped** (no final place on Limitless;
  about half the players of a single-deck event, 91 % of them with an even or losing record). So they count the same
  players as the deck's `count` / `win` (single-deck part). No field is new or removed; the numbers get bigger, and the
  `ra` win rate lower (before: only the placed players, so it was too high). Backfill: 2,513 lists in 44 events (1 API
  call per event, 1 scrape run). Nothing else changes (energy, events, groups, top players, search.json).
- Version 31 (owner, Dec 1): a group holds lists up to **4 cards** apart (`NEAR` 3 -> 4 in `build.mjs`), so `alt[].k`
  can be 1 to 4. Lists 4 cards from a group's representative are now its versions, not separate lists (fewer lists;
  their players count in the group's `nu`, `alt`, `grec`). No field is new or removed.
- Version 30 (request R46 of the UI chat, Nov 29): **all players with this exact list**. The scraper now keeps the
  decklist of every placed player with a public list in single-deck events (any record; rule `all1`; was: W > L or top
  25 %). New fields: **`na`** and **`ra`** on every list that has `nx` (not on `bc` lists) and on every `alt` entry,
  and **`nl`** per deck (see "deck", "list"). No other field changes: the energy votes, `events.json` / `t/` entries,
  groups, `nu`, `nx`, `rec`, `grec`, `fin`, `of`, `alt`, `bc`, `bn` and `search.json` use the same lists as before
  (export.py "core" lists). **Backfill**: about 4,100 older lists of the current set's events, about 11 scrape runs
  (400 requests each); until it is done, `na` / `ra` / `nl` count only the lists fetched so far (see HANDOFF.md R46).
- Version 29 (request R33 of the UI chat, owner decision Nov 23): **Breakout decks**: a deck under 0.2 % share with a
  top-8 finish at a single-deck event of the window with 128+ players (`BRK_PLACE`, `BRK_PLAYERS` in export.py) is in
  `more.json` (after the other decks) with **`brk`**; `data.json` gets a top-level **`brk`** list (see below).
  Nov 27, 2026 (owner): **top 4** (`BRK_PLACE` = 4, was 8). Same format, no new field.
  Nov 29, 2026 (owner): **top 3 % of the field**: place <= players / 32 (`BRK_FIELD`), 64+ players (`BRK_PLAYERS`, was
  128), still top 4: so 1st or 2nd at 64+, 3rd-4th at 128+. Same format, no new field.
- Version 28 (request R25 of the UI chat, approved by the user Nov 15): **adaptive window** of 7, 10 or 14 days,
  never before the current set's release (see "Window"). `window` = `"adaptive"`; new top-level fields in `data.json`:
  **`wd`**, **`wr`**, **`wch`**, **`bige`**; new **`tr.wd`** in `stats.json`. Every number that used the 7-day window
  uses this window (`share`, `win`, rank, `rk0`/`nw`, lists, `alt`, `fin`, `bc`/`bn`, `search.json`, `events.json`, `t/`,
  `stats.json`). Replaces the v18 rule (all sets in a rolling 7 days). Today (Nov 15): 7 days, no change in the numbers.
- Version 27 (request R24 of the UI chat): new file **`stats.json`** for the deck sheet: per deck the 7-day trend
  (share, win rate, rank, players), the matchups against the 10 decks with the highest share, and the card usage of
  its top players. About 29 KB (7 KB gzip). No other file changes. See "stats.json".
- Version 26 (request R23, user decision, Nov 14, 2026): top player = **W − L >= 2 only** (the top 25 % part of v25
  is off: `TOP_PCT = 0` in `pipeline/export.py`). Everything else as in v25 (`bc: 2` = a winning record W > L but no
  finish with W − L >= 2; `bc: 1` = no winning record; `bn`).
- Version 25 (request R22 of the UI chat, approved by the user): stricter **top player**: **W − L >= 2, or a place in
  the top 25 %** of the event (was W > L). All top-player numbers use it (`nu`, `of`, groups, `alt`, `fin`,
  `search.json`). `bc` gets a 2nd value: **`bc: 2` = "close"** (no top player, but a winning record: its best finish
  with W > L); `bc: 1` = below the cut (as before). New **`bn`** on `bc` lists.
- Version 24 (request R21 of the UI chat): every `alt` entry (tweak) has **`fin`**: all its `u` finishes, same row
  format as a list's `fin`. About +15 KB in total (+3 KB gzip).
- Version 23 (request R20 of the UI chat): each `fin` row has 8 values: + `tid` and `pid` of that finish (the
  player's Limitless decklist). About +9 KB (2 KB gzip).
- Version 22 (request R19 of the UI chat): `fin` holds **all** finishes with exactly the list (length = `nx`), not
  only the top 5. About +2.4 KB in data.json.
- Version 21 (request R18 of the UI chat): fewer, clearer lists. A group holds versions up to **2 cards** apart
  ("tweaks", `alt[].k` = 1 or 2); a group after list 1 is shown only with 2+ top players, or 1 top player in the top
  8 of an event with 32+ players. New per list: **`grec`** (the group's combined record) and **`fin`** (the top 5
  finishes with exactly the list). `alt` sorted by `k` first.
- Version 20 (request R17 of the UI chat): each list group is represented by its **most-played version** (was: its
  best-placed finish), so list 1 is the list that the most top players used ("Popular now"). New fields **`nx`**
  (finishes with exactly this list) and **`rec`** (`[w, l, t]` of those finishes) per list, and **`rec`** per `alt`.
- Version 19 (request R16 of the UI chat): permanent share links. New file **`cards.json`** (card id <-> in-game deck
  number); new fields **`tid`** + **`pid`** (the Limitless decklist of the finish) on every list, `alt` entry and
  `t/` list (`pid` only); the `c/` and `z/` images of every card in every stored decklist stay on the site.
- Version 18 (user decision, Nov 13): **simpler new set day.** The 7-day window holds the tournaments of the last
  7 days of **all sets**; on a new set day the old set's events leave it day by day. `set`/`setName`/`setRelease`
  = the newest set that Limitless lists (it changes when Limitless lists the new set, usually on the release day or
  up to about 1 day later). `next` is **not written**; `rk0`/`nw` are written as always (no gap at a set change).
- Version 17 (request R15 of the UI chat): new set day. `data.json` gets **`setRelease`** (release day of `set`) and,
  while a new set has fewer than 3 tournaments on the site, **`next`** (the old set is still shown). `rk0`/`nw` are
  left out on all decks when the build 24 h earlier showed another set (see "New set").
- Version 16 (request R14 of the UI chat): per deck (`decks` and `nolist`, in `data.json` and `more.json`)
  **`rk0`** = the rank 24 h before the build (0 = not in the list then) and **`nw: 1`** = new in the list (first time
  in the list less than 72 h ago). About 10 bytes per deck.
- Version 15 (request R13 of the UI chat): event times for the "Live" status panel: **`ts`** (start) and **`at`**
  (reached the site) per event in `events.json`; **`latest`** (the event that reached the site last) in `data.json`;
  **`changedAt`** (last added tournament of the window) in `data.json` and `events.json`.
- Version 14 (request R12 of the UI chat): the QR is **`q`** (packed bits, about 290 characters) in place of the SVG
  **`qr`** (about 2,800 characters), in every list, `alt` entry, `more.json` and `t/` list (see "Packed QR").
  `qr` is no longer written; the page still reads it (old field). The deploy copy of the page is minified.
- Version 13 (request R11 of the UI chat): new **top player** definition: a player with a **winning record**
  (W > L; ties count neither way) at a single-deck event in the window (was: top 25 % of the players, 8 to 32).
  `nu`, `of`, the list groups, `alt` and `search.json` use it. New list field **`bc`**: a deck with no top player gets
  its best-placed finish as its only list, `"bc": 1` ("below the cut"; `nu` = `of` = 0, no `alt`). `nolist` keeps
  only decks with no single-deck list at all. `events.json` / `t/` do not change.
- Version 12 (request R10 of the UI chat): new field **`nolist`** in `data.json` and `more.json`: the decks of
  that file's share range that have no list in the window, with rank, numbers, name, art and energy, for a disabled
  row in their rank place (see "nolist"). About 0.5 KB in `data.json`, 2 KB in `more.json` on Nov 11.
- Version 11 (request R9 of the UI chat): new file **`more.json`** (the decks with 0.2 % <= share < 0.5 % that
  have at least 1 list, same deck format, for a "Show more decks" button) and new field **`more`** in `data.json`
  (the number of decks in `more.json`). Their other lists are in `v/` as usual; `search.json` includes them.
  About 54 KB (10 KB compressed) on Nov 11 (13 decks).
- Version 10 (request R8 of the UI chat): new files **`events.json`** (the single-deck events of the window, for a
  "Latest Events" tab) and **`t/<tid>.json`** (the public lists of 1 event, in place order, with QR). See below.
  About 18 KB (4 KB compressed) for `events.json`; up to about 110 KB (18 KB compressed) per `t/` file.
- Version 9 (request R6 of the UI chat): new file **`search.json`**, a card index for the search suggestions
  (see below). About 26 KB (about 4 KB compressed).
- Version 8 (request R5 of the UI chat): each `alt` entry has its own **`qr`** (the shown list - `out` + `in`, with
  the list's energy) and the **`sc`**, **`ev`**, **`dt`** of the best finish with that change (like `pl`).
  Size: about 2.7 KB per QR; list 1's `alt` QRs add about 96 KB to `data.json` (about 12 KB when compressed).
- Version 7 (requests R1 + R2 of the UI chat; R4 skipped): the shown lists are the **10 groups with the most top
  players** (then the better best place), not the first 10 groups by place. Lists are written in that order
  (`nu` high first). New optional field **`alt`** per list: the 1-card changes inside the group (see "list").
  Cards are compared by card id: Limitless always uses 1 standard print per card (checked Nov 9), so the page can
  keep comparing by card name.
- Version 6: card thumbnails `c/` are **240 px** wide (were 150; same paths, sharper). New: `z/<cardId>.webp`
  (367 px, for the zoom view), `packs.json` + `p/<image>.webp` (booster pack of each card). The page uses all three
  in the card popup (since artifact version 223).
- Version 5: `eg` has 2 values: `2` = energy from the deck's other lists (most common energy shown by Limitless),
  `1` = from the attack costs. Absent = shown by Limitless for this list. The page can treat both as "not from
  this list's event".
- Version 4: **window = last 7 days** (new field `window`: `"7d"`). `count`, `share`, `w`/`l`/`t`, `win`, the deck
  selection and the lists all use the last 7 days. `of` = **all** the deck's finishes with a readable list in
  the window (not only the best ones).
- Version 3: up to **10 lists** per deck (`nv` 1..10) from the deck's **20 best finishes** (`of` max 20);
  finishes are ranked by place relative to the event size (5th of 547 before 2nd of 153).

## UI words (Nov 9, 2026; top player rule changed Nov 11, v13, and Nov 14, v25)

"Finish" in this contract is NOT the Limitless meaning ("top finishes" on a Limitless deck page = all shown placings,
whole set, all events). Our finish = one player's place at a single-deck event in the last 7 days, with a public
decklist, that is a **top player**: **W − L >= 2** (ties do not count), **or a place in the top 25 %** of the event
(place <= players × 0.25; 10th of 40 passes, 11th of 40 does not). Until v24: W > L; until v12: a top-25 % place.
- pill: "Used by `nu` of `of` top players" (was "Played in N of M finishes")
- ⓘ text (UI chat to update): the v25 rule above, for example "A top player won at least 2 more matches than they
  lost, or placed in the top 25%, at a single-deck event in the last 7 days."
- "Close" (`bc: 2`): the deck has no top player, but a player with a winning record (W > L); the shown list is the
  best of those. Not a top player.
- "Below the cut" (`bc: 1`): the deck's best-placed player when the deck has no player with a winning record.
- footer: "up to 10 lists per deck, from the decklists of top players"
Use the same word in new docs and UI notes.

## Files

| Path | Content | Loaded |
|---|---|---|
| `data.json` | deck table + the best list of each deck | at page load |
| `v/<deckId>.json` | the other lists of 1 deck (only when the deck has more than 1 list) | on demand |
| `c/<cardId>.webp` | card image, 240 px wide (also used for the deck icons via `art`, and for the `alt` cards) | per card |
| `z/<cardId>.webp` | **new in v6.** card image for the zoom view, 367 px wide (the full PocketDecks source, about 29 KB) | on tap |
| `packs.json` | **new in v6.** set and booster pack of every card on the site (see below) | on demand |
| `p/<image>.webp` | **new in v6.** booster pack image, 200 px wide (about 23 KB); promo cards without a pack image use the promo set logo | on demand |
| `search.json` | **new in v9.** card index for the search: every card on the page, the decks that play it, copies and top players (see below) | when the search box opens |
| `more.json` | **new in v11.** the decks with 0.2 % <= share < 0.5 % and at least 1 list (see below) | when "Show more decks" is tapped, or a search result points to one of its decks |
| `events.json` | **new in v10.** the single-deck events of the window, newest first, with winner and top 8 (see below) | when the events tab opens |
| `t/<tid>.json` | **new in v10.** the public lists of 1 event, in place order, with QR (see below) | when an event opens |
| `cards.json` | **new in v19.** card id <-> in-game deck number, for share links (see below). About 100 KB (32 KB gzip) | when a link is shared or opened |
| `stats.json` | **new in v27.** per deck: 7-day trend, matchups against the top 10 decks, card usage of its top players (see below). About 29 KB (7 KB gzip) | when a deck sheet opens the first time |
| `e/<energy>.webp` | energy icon, 48 px (`grass`, `fire`, `water`, `lightning`, `psychic`, `fighting`, `darkness`, `metal`) | per energy |

`cardId` = lower-case set + 3-digit number, for example `b1a-014`, `c1-127`, `pa-007` (promo A).

## data.json

```json
{
  "updatedAt": "2026-11-08T14:31:44.532Z",
  "set": "C1",
  "setName": "Dual Fusion",
  "format": "standard",
  "window": "adaptive",
  "wd": 7,
  "span": ["2026-11-02", "2026-11-08"],
  "summary": { "tournaments": 34, "players": 4478, "matches": 12228 },
  "decks": [ <deck>, ... ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `updatedAt` | ISO time | build time |
| `set`, `setName` | string | the current set: the newest set that Limitless lists (v18: the window can also hold events of the set before it, in the first 7 days of a set) |
| `setRelease` | date | **new in v17.** release day of `set` (`YYYY-MM-DD`) |
| `next` | — | **v17 only, not written since v18** (the page can keep reading it; it is always absent) |
| `window` | string | **new in v4.** v28: `"adaptive"` = the adaptive window (see "Window"); until v27 `"7d"` (last 7 days) |
| `wd` | int | **new in v28.** the window length in days: 1-7 in the first days of a set, then 7, 14 or 21 (v41; was 7, 10, 14). Shorter only in a hold or right after FLOOR |
| `wr` | string or absent | **new in v28.** why `wd` is not 7: `"late"` (widened: too few players), `"early"` (cut at the set release) |
| `wch` | 1 or absent | **new in v28.** the window start moved by more than 1 day since yesterday (the length changed, or a new set day): days came in or went out at once, so the page hides the 24 h rank arrows. Absent when the window only grew by today (first days of a set) or moved by 1 day |
| `nx` | object or absent | **new in v34.** a new set is out but not shown yet (launch hold, release day R in UTC): `{"set": "C2", "name": "<set name>", "release": "YYYY-MM-DD", "at": "<R+1>T00:00:00Z"}`. The data is still the old set's (`set`, `setName`, `setRelease`, window ending on R − 1). `at` = the earliest switch time; with no finished single-deck event of the new set by then, the hold lasts until the first one (`nx` stays, `at` is then in the past). Absent = no hold. (Not the list field `nx`: this one is top level) |
| `bige` | [tid, %] or absent | **new in v28.** the biggest single-deck event of the window, when it has more than 25 % of the window's players (single-deck players). Also logged in the build (notice "Big event") |
| `format` | string | always `standard` |
| `span` | [date, date] | first and last tournament day in the window (`YYYY-MM-DD`); inside the `wd` days that end on the build day |
| `summary` | object | **new.** tournaments, players (entries) and played matches in the window |
| `summary.noMulti` | object | Nov 26, 2026: the same 3 counts without multi-deck events (they are not listed on the site). The page's top line uses it; old data without it: the page uses `summary` |
| `decks` | array | most players first, max 40, share >= 0.5 % |
| `more` | int | **new in v11.** number of decks in `more.json`; `0` = no button |
| `latest` | object or absent | **new in v15.** the single-deck event of the window that reached the site last (largest `at`, then latest `ts`): `{tid, name, players, ts, at, dt}`, same values as in `events.json` (open it there by `tid`). Absent when the window has no single-deck event |
| `changedAt` | ISO time or absent | **new in v15.** the last time a tournament of the window (also multi-deck) reached the site = the largest `at` of the window's tournaments. `updatedAt` is the build time ("checked"); `changedAt` <= `updatedAt` |
| `brk` | array or absent | **new in v29.** Breakout decks (in `more.json`), 1 entry each with its best finish, best first (place, then the bigger event): `{id, name, art, tid, place, players, ev}` (`ev` = the event name as Limitless shows it). Absent when none |
| `nolist` | array | **new in v12.** decks with share >= 0.5 % (max-40 rule as `decks`) and no list in the window, by rank (see "nolist"); `[]` = none |

### deck

| Field | Type | Meaning |
|---|---|---|
| `id` | string | Limitless archetype slug, e.g. `mega-charizard-y-ex-b1a-entei-ex-a4a` |
| `rank` | int | position by players (1 = most); can skip numbers (the missing ranks are in `nolist`) |
| `rk0` | int | **new in v16.** the deck's rank 24 h before this build (`updatedAt` − 24 h), same rules (see "Rank 24 h ago"); `0` = not in the list then (under 0.2 % share or no entries). Always written (v17 left it out across a set change; v18 does not) |
| `nw` | 1 or absent | **new in v16.** new in the list: its first time in the list (0.2 % share or more) since the set release was less than 72 h before this build, and more than 72 h after the release. The page shows NEW and ignores `rk0` then |
| `name` | string | display name, e.g. `Mega Charizard Y ex Entei ex` (same as Limitless) |
| `count` | int | players with this deck in the window (v40: single-deck events only) |
| `share` | number | % of all decks in the window (2 decimals; v40: of the single-deck entries) |
| `w`, `l`, `t` | int | match wins, losses, ties (no mirrors, no byes, no multi-deck events) |
| `win` | number or null | win rate % = (w + 0.5·t) / (w + l + t); null when no matches |
| `art` | [cardId] | the 1 or 2 named Pokémon (deck icon) |
| `nv` | int | number of distinct lists (1..10); `v/<id>.json` exists when > 1 |
| `nl` | int | **new in v30.** the deck's players in the window (single-deck events, any record; v32: dropped players too) with a stored decklist. Also on `bc` decks. Not in `nolist` rows |
| + list fields | | the most used list of the deck (list 1, see "list") |

### list (list 1 in `data.json`, lists 2..`nv` in `v/<id>.json`)

A list is the representative of a **group** (v20, request R17): the group's **most-played version**.
1. All top-player finishes of the deck are counted by exact version (the 20 cards by card id): `n` finishes, their
   combined record, their best place (place / players).
2. Versions are read by `n` (high first), then win rate ((W + 0.5·T) / (W + L + T), as in the deck table), then best
   place; a version joins the first group whose representative is **2 cards or less** away (v21; was 1), else it
   starts a group and represents it. So no `alt` has more finishes than its list's `nx`, and every 2 shown lists of a
   deck are 3+ cards apart.
3. Groups are sorted by `nu` (high first), then the group's win rate, then its best place. Shown (v21): list 1
   always; then each group with **2+ top players** (`nu` >= 2), or with 1 top player whose finish is in the **top 8**
   of an event with **32+ players**; at most 10. Groups not shown still count in `of` and in `search.json`.
The list's `ev`, `pl`, `sc`, `dt`, energy, QR, `tid`, `pid` come from the representative version's best finish.
(Until v19: the representative was the group's best-placed finish, so list 1 could be a version that few used.)

| Field | Type | Meaning |
|---|---|---|
| `cards` | [{id, n, c}] | card id, card name, count (20 cards in total) |
| `energy` | [string] | energy types, 1 to 3 |
| `eg` | 2, 1 or absent | absent = energy shown by Limitless for this list; 2 = the event did not show it, so the most common energy of the deck's other Limitless lists; 1 = no list of the deck shows it, so guessed from the attack costs |
| `q` | string or null | **new in v14.** in-game deck code as a packed QR (see "Packed QR"); null when no code was possible |
| `qr` | SVG string | **old (v1-v13), not written since v14**; still read by the page. Same QR as `q`, as SVG (black modules, no background) |
| `ev` | string | tournament name (of the representative) |
| `pl` | string | place, e.g. `1st of 273`; v33: `– of 233` when the list's finish is a dropped player's (no place) |
| `sc` | string | record W-L-T, e.g. `11-1-2` |
| `dt` | date | tournament day `YYYY-MM-DD` |
| `tid`, `pid` | string | **new in v19.** Limitless tournament id (24 hex characters) and player id of the finish that gives `ev`/`pl`/`sc`/`dt`. Link: `https://play.limitlesstcg.com/tournament/<tid>/player/<pid>/decklist`. Also on `bc` lists. Absent only for a list without a decklist page (none today) |
| `nu` | int | finishes in the group: exact copies + 1-card changes. UI: "top players" (see "UI words"). `0` on a `bc` list |
| `of` | int | all the deck's finishes with a readable list in the window (also those of groups that are not shown). UI: "top players". `0` on a `bc` list |
| `bc` | 1, 2 or absent | **new in v13; 2 new in v25.** The deck has no top player in the window, so this is its only list (`nv` 1), `nu` = `of` = 0, no `alt`/`nx`/`rec`/`grec`/`fin`; `pl`, `sc`, `ev`, `dt`, `tid`, `pid`, energy and QR as for any list; the deck is not in `search.json`. **`bc: 2` "close"**: the deck has a finish with a winning record (W > L): its best-placed one. **`bc: 1` "below the cut"**: no winning record: its best-placed finish with any record |
| `bn` | int | **new in v25, only on `bc` lists.** the deck's finishes in the window with a winning record (W > L) and a list; `0` on `bc: 1` |
| `grec` | [w, l, t] | **new in v21.** the combined record of all finishes of the group (exact copies + tweaks) = `rec` + the sum of `alt[].rec`. Absent on `bc` lists |
| `fin` | array or absent | **new in v21.** the finishes with exactly this list, best place (place / players) first (v33: best rank first, see the v33 note; dropped rows have place `null`): `[[place, players, w, l, t, "YYYY-MM-DD", "tid", "pid"], ...]`. v22: **all** of them (length = `nx`; v21: the top 5). v23: + `tid`, `pid` of the finish (link `https://play.limitlesstcg.com/tournament/<tid>/player/<pid>/decklist`; left out, 6 values, when there is no decklist page: none today; the event name is in `events.json` by `tid`). The first row is the list's own finish (same `tid`/`pid` as the list). The sum of the records = `rec`. Only when `nx` >= 2 |
| `fo` | array or absent | **new Dec 4 (UI chat), documented in v33.** the finishes with exactly this list that are not top players (on a deck with a top player), same row format and order as `fin`. v33: dropped players' rows have place `null`. `nx` rows (`fin`, or the list's own finish) + `fo` = `na` |
| `nx` | int | **new in v20.** finishes with exactly this list (the exact copies). Always `nu` = `nx` + the sum of `alt[].u`. Absent on `bc` lists |
| `rec` | [w, l, t] | **new in v20.** the combined record of the `nx` finishes (match wins, losses, ties). Absent on `bc` lists |
| `alt` | array or absent | **new in v7.** the distinct 1-card changes inside the group (see below). Absent when the group has only exact copies |
| `na` | int | **new in v30.** players in the window (single-deck events, **any record**; v32: **dropped players too**, until v31 placed only) whose stored decklist is exactly this list's 20 cards (by card id). Always `na` >= `nx` (the build checks it). Absent on `bc` lists |
| `ra` | [w, l, t] | **new in v30.** the combined record of those `na` players **from the pairings**, with the deck win-rate rules: real matches only (no bye, missed round, double loss), mirror matches not counted, an unknown opponent deck counts. So `ra` is not `rec` + more: `rec` is the standings record (byes and mirrors in). Absent on `bc` lists |

`alt` entry:

```json
"alt": [
  { "in":  [{ "id": "b4-154", "n": "Soothing Shore", "c": 1 }],
    "out": [{ "id": "pa-006", "n": "Red Card",       "c": 1 }],
    "u": 2, "pl": "15th of 203",
    "q": "41:/n9H...", "sc": "7-4-0", "ev": "The Breakfast Club Daily-FA +", "dt": "2026-11-03" }
]
```

| Field | Meaning |
|---|---|
| `in` | cards that the change has and the shown list does not ({id, n, c}; v21: up to 2 cards: 2 different cards, or 1 card with `c: 2`) |
| `k` | **new in v21.** cards changed: 1 to 4 since v31 (3 since Nov 17, 2 before) (= the sum of `in[].c` = the sum of `out[].c`) |
| `out` | cards of the shown list that the change does not have |
| `u` | finishes ("top players") with exactly this change |
| `pl` | the best place among them (same format as `pl`) |
| `q` | (v14; `qr` SVG in v8-v13) packed QR of this version: the shown list's `cards` - `out` + `in`, with the shown list's `energy` (same SVG options and decode check as a list's `qr`); null when no code was possible |
| `sc` | **new in v8.** record W-L-T of the best finish with this change |
| `rec` | **new in v20.** `[w, l, t]`, the combined record of the `u` finishes with this change (`nx` is not written: it equals `u`) |
| `fin` | **new in v24.** all `u` finishes with exactly this tweak, best place first, rows as a list's `fin`: `[place, players, w, l, t, "YYYY-MM-DD", "tid", "pid"]` (also when `u` = 1). The first row is the entry's `pl`/`sc`/`dt`/`tid`/`pid`; the records add up to `rec`. For a list: `nu` = its exact finishes (`nx`) + the sum of `alt[].fin` lengths |
| `ev` | **new in v8.** tournament name of that finish |
| `dt` | **new in v8.** tournament day of that finish (`YYYY-MM-DD`) |
| `tid`, `pid` | **new in v19.** the Limitless decklist of that finish (same as on a list) |
| `na`, `ra` | **new in v30.** as on a list, for this version's 20 cards (the list's `cards` − `out` + `in`): players with exactly this version (any record) and their pairing record. `na` >= `u` |

Sorted by `k` (1 first), then `u` (high first), then win rate, then best place (v21; until v20: `u`, then best place).
Always: `nu` = exact copies + the sum of all `u`.
Every `in`/`out` card id has a `c/` image. The version's energy is always the list's energy; when an added Pokémon
needs another type, the build log says so (none on Nov 9). The QR check decodes every `alt` QR before deploy. Example UI text: "Also played: −1 Red Card +1 Soothing Shore
(2 top players, best 15th of 203)".

### Window (v28, request R25; v34, request R87, owner Dec 8)

Code: `pipeline/window.py`. For the build day D (UTC); R = a set's release day (Limitless set list, UTC date):
1. **FLOOR** = the release day of the newest set with **R < D** (v34: the release day itself is a **hold**) **that has at
   least 1 finished single-deck event on or after R** (R25: the deck table is never empty). The window never starts
   before FLOOR.
2. **Hold (v34):** while a set with R <= D is newer than FLOOR (its release day, or later while it has no finished
   single-deck event), the old set is shown, its window **ends on R − 1**, and `data.json` has `nx`.
3. **Days 1-7 of the set** (D < FLOOR + 7): window = FLOOR .. D (`wr` "early" while `wd` < 7). Day 2 has `wd` 2 (the
   release day + today).
4. **From day 8 (v34, one way):** lengths **`WINDOW_STEPS = [7, 14, 21]`** (v41, R109; was `[7, 10, 14]`), **`MIN_PLAYERS = 1750`** (players of
   single-deck events; v42: players with a known deck). The length only grows in a set: if the current length has fewer than 1,750 players, the next
   longer step with 1,750 (else 21). A longer step that does not have its full days since FLOOR yet is taken without a
   count (a quiet set's day 8: 14). **Stable day:** a length's players are counted on the same number of complete days,
   ending the day before D, so the length is fixed for the whole day and can change only at midnight UTC. The length
   comes from a chain from FLOOR (no stored state). R25's hysteresis (1,800 to get shorter) is removed.
5. Window = the `wd` days that end on D (or R − 1 in a hold), not before FLOOR.
- C1 with this rule (v41, simulated Dec 15 with data up to Dec 15): hold Oct 29; early Oct 30 – Nov 3; 7 days Nov 4 –
  Nov 20; 14 days from Nov 21 (day 24); 21 days from Dec 11 (day 44). The rule's count (complete days) is never under
  1,750 (lowest 1,754, Nov 20); the shown window's players from day 8: lowest 1,611 (Dec 10), Dec 15: 2,053.
  The old steps `[7, 10, 14]` gave 10 days from Nov 21, 14 from Dec 4, and 5 days under 1,750 (Dec 15: 639 players).
- Set of an event (v34): the newest non-promo set with a release on or before the event's day (build_db.py, from
  data/sets.json at build time), not the set the scraper wrote at fetch time.
- `rk0`/`nw`: "the list at time T" uses the window a build at T would have used (the rule with the tournaments known
  at T). `summary.players` counts all events of the window (multi-deck too), so it can be higher than the rule's count.

### New set day (v18, user decision Nov 13; replaced by "Window" in v28)

- The window = the tournaments of the last 7 days, of **all sets**. On a new set day nothing special happens: the old
  set's events stay in the window and leave it day by day, the new set's events come in.
- `set`, `setName`, `setRelease` = the newest set that Limitless lists. Limitless adds a new set on its release day
  or up to about 1 day later (B4b Sep 30: listed the same day; B4a Aug 27: the next morning), so the name can change
  some hours after the release.
- `rk0`/`nw` as always. NEW: the first-time search starts 7 days before the current set's release, so decks that
  carry over from the old set are not NEW; a deck that first enters the list after that is NEW for 72 h.
- No `next`. Note for the page: in the first 7 days of a set, `summary.tournaments` counts the events of both sets.
- Card data: a new set's cards need the newer card packages (`pokemon-tcg-pocket-database` for the game ids of the
  QR codes, `pokemon-tcg-pocket-cards` for names and images). Until they are updated in the repo, lists with new cards
  have no QR (the build logs "no game id").

### Rank 24 h ago and NEW (new in v16)

Computed from the times the tournaments reached the site (`fetched_at` of the raw file, the `at` of `events.json`;
the raw files are written once, so no stored history is needed). "The list at time T" = what a build at T would have
shown: the current set's tournaments with `at` <= T and a day in the 7 days that end on T's date (UTC); share as for
`share` (every deck of an entry counts, multi-deck too); decks with 0.2 % share or more; rank by players, then id.
- `rk0` = the deck's rank in the list at `updatedAt` − 24 h (0 when not in it).
- `nw` = the first T since 7 days before the current set's release (checked at every tournament `at` and every
  midnight UTC, the only times the list can change) at which the deck is in the list, is less than 72 h ago.
- Note: the site's history starts with the first fetch on Nov 8, 2026 (all tournaments before it have `at` = Nov 8),
  so a "first time" is never before Nov 8 for set C1.
- Checked Nov 12: `rk0` of all 57 decks equals the ranks of a build from the repo data of 24 h earlier.

### Packed QR (new in v14)

`q` = `"<n>:<base64>"`:
- `n` = modules per side (no quiet zone; the page draws the quiet zone);
- the n × n grid, **row-major, MSB first**: module k (row `k / n`, column `k % n`) is bit `128 >> (k & 7)` of byte
  `k >> 3`; 1 = dark; the last byte is padded with 0 bits; standard base64 with `=` padding.
- Error correction M, from the `qrcode` package (the same grid as the SVG `qr` before v14; checked on 510 QR codes).
- Decode (JS): `const [n, b] = q.split(":"), bin = atob(b); dark(k) = bin.charCodeAt(k >> 3) & (128 >> (k & 7))`.
- The QR check before deploy draws every `q` with a quiet zone, reads it with jsQR and compares the deck code with
  the list's cards and energy.

### nolist (new in v12)

```json
"nolist": [ { "rank": 18, "id": "mega-greninja-ex-c1-suicune-ex-a4a", "name": "Mega Greninja ex Suicune ex",
              "count": 21, "share": 0.76, "win": 52.3, "art": ["c1-042", "a4a-020"], "energy": ["water"] } ]
```

| Field | Meaning |
|---|---|
| `rank`, `id`, `name`, `count`, `share`, `win` | same as a deck (`win` can be null) |
| `rk0`, `nw` | **new in v16.** same as a deck |
| `art` | the 1-2 named Pokémon, same rule as a deck's `art`; every id has a `c/` (and `z/`) image |
| `energy` | from the newest decklist of the deck in the current set (any event, also multi-deck; energy rule as for lists); else the deck's energy vote or the attack costs of the named Pokémon. Can be `[]` (only colorless costs) |

Sorted by rank. A deck is in `nolist` when none of its finishes in the window has a public single-deck list (since
v13 the pipeline fetches a "below the cut" list for such decks, so `nolist` keeps only decks that are only in
multi-deck events, or whose list is not fetched yet). No `w`/`l`/`t`, no lists,
no QR. Without a decklist in the set, `art` comes from the slug (named Pokémon + set code; checked Nov 11: the same
art as the lists for 53 of 53 decks).

### v/&lt;deckId&gt;.json

```json
{ "id": "<deckId>", "vars": [ <list>, ... ] }
```

The lists 2..`nv` of the deck, in order (`nu` high first). Same fields as "list" (no `art`).

## more.json (new in v11)

```json
{ "updatedAt": "2026-11-11T14:00:00Z", "window": "7d", "min": 0.2, "decks": [ <deck>, ... ], "nolist": [ ... ] }
```

| Field | Meaning |
|---|---|
| `updatedAt`, `window` | same as `data.json` (same build) |
| `min` | the lowest share % in this file (`0.2`) |
| `decks` | same `<deck>` format as `data.json` (list 1 fields, `alt`, QR), for the decks with `min` <= share < 0.5 %, most players first. **Only decks with at least 1 list** (a deck without a public list is left out). Also a deck with 0.5 % or more that is over the 40-deck limit of `data.json` would go here (none so far). v29: also the **Breakout decks** (share under 0.2 %, a top-8 finish at a 128+ player single-deck event of the window), last, with **`brk`** = `[[tid, place, players, event name], ...]`, their qualifying finishes, best first |

- `nolist` (**new in v12**): the decks with `min` <= share < 0.5 % and no list in the window, same format as in
  `data.json`.
- `rank` continues the global order by players: the ranks are after the last rank of `data.json` (`decks` and
  `nolist`). `decks` + `nolist` of both files = ranks 1..N with no gap (N = all decks with 0.2 % share or more).
- Lists 2..`nv` are in `v/<deckId>.json`, same rules (10 groups, `alt`, QR check before deploy).
- `search.json` includes the cards and decks of `more.json`; `events.json` `decks` uses their list 1 as for
  `data.json` decks.

## events.json (new in v10)

```json
{ "updatedAt": "2026-11-10T13:05:00Z", "window": "7d", "changedAt": "2026-11-10T12:01:04Z",
  "events": [
    { "tid": "6912...", "name": "xPabsy Cup #13 - $20", "dt": "2026-11-09", "ts": "2026-11-09T17:00:00Z",
      "at": "2026-11-09T21:51:38Z", "players": 215,
      "url": "https://play.limitlesstcg.com/tournament/6912.../standings", "nl": 32,
      "win": { "deck": "greninja-ex-b1-mega-greninja-ex-c1", "name": "Greninja ex Mega Greninja ex",
               "art": ["b1-073", "c1-042"], "energy": ["water"], "sc": "12-1-1" },
      "top": [["greninja-ex-b1-mega-greninja-ex-c1", 1], ["...", 2]] } ],
  "decks": { "greninja-ex-b1-mega-greninja-ex-c1": { "name": "Greninja ex Mega Greninja ex",
             "art": ["b1-073", "c1-042"], "energy": ["water"] } } }
```

| Field | Meaning |
|---|---|
| `changedAt` | **new in v15.** same as in `data.json` |
| `events` | every **single-deck** Standard event of the window (multi-deck events are left out: no single list per player), newest first (start time) |
| `tid` | Limitless tournament id; the event's lists are in `t/<tid>.json` |
| `name`, `dt`, `players`, `url` | event name, day `YYYY-MM-DD`, entries, Limitless standings link |
| `kn` | **new in v42 (R110), optional.** players with a known deck, only when less than `players` (for a note such as "Decks known for 3 of 91 players"). Absent = every player has a deck |
| `ts` | **new in v15.** start time, ISO UTC (`"2026-11-11T22:00:00Z"`; Limitless start time) |
| `at` | **new in v15.** when the event reached the site, ISO UTC: the time the scraper stored the finished tournament (raw `fetched_at`; the raw file is written once, so `at` does not change later). Usually 1-5 h after `ts` (the event must end, then the next hourly run finds it) |
| `nl` | number of lists in `t/<tid>.json` (the public decklists: top 25 % of the players, 8 to 32; events fetched before Nov 9: 16). Not changed by the v13 top-player rule |
| `win` | the 1st place: `deck` id, display `name` (same naming as `data.json`), `art` (1-2 card ids, from the winner's list when it is public), `energy` (the winner's list when public, else the deck's), `sc` record. null only when the 1st place has no deck |
| `top` | the decks of places 1 to 8 as `[deckId, place]`, place order (with or without a public list) |
| `decks` | `{deckId: {name, art, energy}}` for every deck id in `win`, `top` and `t/`. For decks in `data.json` or `more.json`: their list 1. Other decks: a recent list of the current set (energy rule as for lists) |

## t/&lt;tid&gt;.json (new in v10)

```json
{ "tid": "6912...", "lists": [
  { "pl": 1, "place": "1st of 215", "deck": "greninja-ex-b1-mega-greninja-ex-c1", "sc": "12-1-1", "p": "IamCOMPLEX",
    "energy": ["water"], "cards": [{ "id": "b1-073", "n": "Greninja ex", "c": 2 }], "q": "37:/q8..." } ] }
```

| Field | Meaning |
|---|---|
| `lists` | 1 entry per public decklist of the event, place order (1st first) |
| `pl` | place number |
| `place` | place text, same format as a list's `pl` in `data.json` (`1st of 215`) |
| `deck` | archetype id (name, art, energy in `events.json` `decks`) |
| `sc` | record W-L-T |
| `p` | the player's name as Limitless shows it (public) |
| `pid` | **new in v19.** the Limitless player id (the decklist link uses the file's `tid`) |
| `energy`, `eg`, `cards`, `q` | same rules as a list in `data.json` (energy shown on the page, else `eg: 2` the deck's most common Limitless energy, else `eg: 1` attack costs; QR decoded before deploy). Every card id has a `c/` image and is in `packs.json` |

## cards.json (new in v19)

```json
{ "v": 1, "c": [[1018, "a1-001", "Bulbasaur"], [1018, "a1-227"], [1019, "a1-002", "Ivysaur"]] }
```

| Field | Meaning |
|---|---|
| `c` | one row per card print that has an in-game deck number: `[nr, cardId, name?]`, sorted by `nr`, then `cardId` |
| `nr` | the game's deck builder number (`getCardDeckBuilderNr`, the same as in the QR codes). Several prints (alt arts, reprints) share 1 `nr` |
| `name` | only on the **display print** of each `nr`: the print that the site's lists use (it has a `c/` image), else the lowest rarity (◊ first), then the oldest release |

Rebuilt on every build from the card packages. Checked before deploy: for every list, `alt` version and event list,
the deck code made from `cards.json` (card ids -> `nr` in the list's card order, the list's energy) is the same text
as the code inside its QR.

## Images (v19)

`c/` and `z/` keep the images of **every card in every stored decklist** (all events since the set's backfill, also
lists not shown), not only today's cards. So an old share link still shows its cards. Nov 13: 438 cards, `c/` 8 MB,
`z/` 15 MB. Every display print in `cards.json` that a stored list uses has an image.

## stats.json (new in v27)

```json
{ "v": 1,
  "days": ["2026-11-08", "...", "2026-11-14"],
  "top": ["mega-charizard-y-ex-b1a-entei-ex-a4a", "..."],
  "d": { "<deckId>": {
    "tr": { "s": [8, 8.3, 8.5, 9.5, 10.2, 10.3, 11.2], "w": [46.3, 47.5, 48.1, 50.1, 51.4, 52, 52],
            "r": [1, 1, 1, 1, 1, 1, 1], "n": [353, 366, 374, 389, 416, 421, 398] },
    "mu": [["mega-lucario-ex-b3-lucario-a2", 29, 32, 2], ["suicune-ex-a4a-baxcalibur-b2a", 23, 53, 5]],
    "cu": [["a4a-010", 64, 2], ["c1-018", 64, 1.3], ["b4-155", 42, 1]] } } }
```

| Field | Meaning |
|---|---|
| `days` | the 7 trend days (UTC, oldest first); the last = the build day |
| `top` | the 10 decks with the highest share now (the order of `data.json`), the opponents of `mu` |
| `d` | 1 entry per deck in `data.json` and `more.json` (`decks` and `nolist`) |
| `tr` | trend, 1 value per day of `days`, for **that day's window** (v28: the adaptive window of that day, by the same rule; v27: the 7-day window that ends on that day; all tournaments known at build time; same rules as `share`, `win`, `rank`, `count`). So the last values = the deck's `share` (`s`, 1 decimal), `win` (`w`, 1 decimal), `rank` (`r`) and `count` (`n`) |
| `tr.s` / `tr.w` | share % / win rate %, 1 decimal; `null` = no players that day (`w`: or no matches) |
| `tr.r` | rank in the list that day (0.2 % share or more, players high first); `0` = not in the list |
| `tr.n` | players of the deck in that window; `null` = none. The page fades days with few players (under 30) |
| `tr.wd` | **new in v28.** the window length (days) of each trend day, so the page can mark the days where it changed |
| `mu` | absent or `[[oppId, w, l, t], ...]`: this deck's record against each `top` deck (not itself) with **1+ games** (`MU_MIN` in `pipeline/export.py`; 10 until Nov 30, 2026: the page shows the games and marks small samples as unsure), in `top` order. Same rules as `win`: single-deck events, real matches, no mirrors. Win rate = (w + 0.5·t) / (w + l + t) |
| `cu` | absent on `bc` and `nolist` decks; else `[[cardId, players, avg], ...]`, players high first (then avg): every card that any of the deck's top players played (the `of` finishes). `players` = top players with the card (`players` = `of`: core card, in every list); `avg` = average copies among them (1 decimal). A card = all prints with the **same name and text** (ability, trainer text, attacks with cost and damage; PocketDecks card data), so an alternate art does not split the count; same name with another text (2 different "Pikachu ex") = 2 rows. `cardId` = the `cards.json` display print of its most-played print; every `cardId` has a `c/` image and is in `packs.json` |
| `ca` | **new in v38 (R98); on every deck since v39 (R100).** the same as `cu` (`[cardId, players, avg]`, the same print merge and display print, players high first; every `cardId` has a `c/` image and is in `packs.json`), but over **all** the deck's players in the window with a stored list (1 per player, their best finish). On a deck with a top player it is next to `cu`; on a deck with no top player (`bc: 1` / `bc: 2`) it is alone (no `cu`). The first row's `players` is about the deck's players with a list (`nl`). For "Packs to Open" (`ca || cu`). `cu` stays the top players only |
| `wdays` | (Dec 6) the days of the window, oldest first; the day index of `dy` |
| `dy` | (Dec 6) per deck, 1 value per day of `wdays` (`null` = no single-deck event that day): `s` share %, `w` win rate % (real matches, no mirrors), `g` games, `n` entries, `m` / `u` top results (W − L >= 3) with a top-8 place / without, `sd` share change vs the days before the window. `rs` = the top results `[day index, place, players, W, L, T, tid, pid]` (`place` 0 = dropped) |
| `dy.ra` | **new in v35 (R88).** **every** entry of the deck in the window (any record, placed or dropped), the same entries as `n`, same row format as `rs` (`place` 0 = dropped). Sorted by day index, then the placed rows by place / players, then the dropped rows. Checks in the build test: rows per day = `n[i]`; rows with W − L >= 3 = `m[i] + u[i]`; every `rs` row is in `ra` |

Checked on the first build (Nov 14 data): every deck's last `tr` values equal `share` / `win` / `rank` / `count`; every
`mu` opponent is in `top`, no row under 10 games, the sums are at most the deck's `w`/`l`/`t`; the `cu` cards with
`players` = `of` are in every top-player list; no 2 rows of 1 card. Limitless lists use 1 print per card, so no row
merges 2 prints today (the rule is ready for alternate arts).

## search.json (new in v9)

```json
{ "cards": [
  { "id": "c1-098", "n": "Dratini", "u": 11,
    "decks": [["giratina-ex-c1-dragonair-b4", 2, 9], ["dragonair-mega-rayquaza-ex-b4", 2, 2]] } ] }
```

| Field | Meaning |
|---|---|
| `cards` | 1 entry per card id that is in a shown list or an `alt` version (`in` card) of any deck in `data.json` or (v11) `more.json` (v13: not the `bc` decks). Sorted by `u`, high first |
| `id`, `n` | card id and card name (every `id` has a `c/` image) |
| `u` | sum of the top players over all decks (the third value of each `decks` entry) |
| `decks` | `[deckId, usual copies, top players]`, sorted by top players, high first. Top players = the deck's finishes in the window whose list has the card (all groups, also those not shown: the same population as `of`). Usual copies = the copies in the deck's most used shown list that has the card; else the most common count among those finishes. Only decks with at least 1 such finish |
| `decks` 4th value | **new in v38 (R98).** `[deckId, usual copies, players, 1]`: a deck with **no top player** (`bc: 1` or `bc: 2`, data.json and more.json): `players` = **all** its players' finishes in the window whose list has the card (no top players exist), `usual copies` by the same rule. These entries come after the 3-value entries, and they add **0** to `u`. A card that only such decks show has `u: 0` and only 4-value entries, so it sorts last. The 3-value entries and `u` are the same as before v38 (checked). The card pages (`/cards/…`, page.mjs) use only the 3-value entries: a card with no top-player entry gets no card page |
| `k` | **new in v36 (R94).** card kind: `p` Pokémon, `i` Item, `t` Pokémon Tool, `s` Supporter, `d` Stadium. These are all the kinds in the PocketDecks data today (Trainer subtypes Item, Tool, Supporter, Stadium); a new kind would get a new letter here. The build reports a problem when a card has no `k` |
| `st` | **v36**, Pokémon only: `0` Basic, `1` Stage 1, `2` Stage 2 |
| `ef` | **v36**, Pokémon only: the name it evolves from, as the card shows it (`"Charmeleon"`); `""` for a Basic. Mega Pokémon evolve from their line (Mega Charizard Y ex: `"Charmeleon"`, `st` 2) |
| `ty` | **v36**, Pokémon only: the card type, lower case: `grass`, `fire`, `water`, `lightning`, `psychic`, `fighting`, `darkness`, `metal`, `dragon`, `colorless` |
| `ex`, `mg` | **v36**, Pokémon only: `1` on ex Pokémon / Mega Pokémon; absent otherwise |
| `fo` | **v36**, Items only: `1` on a Fossil Item (its text: "Play this card as if it were a 40-HP Basic [C] Pokémon"; 11 names in the data: Helix, Dome, Skull, Armor, Plume, Cover, Jaw, Sail, Claw, Root Fossil, Old Amber). **Deck rule:** a Fossil is an Item card, so it does **not** count as the "at least 1 Basic Pokémon" of a deck (the pipeline chat's reading; it is also not a Basic for the starting-hand rule, per mein-mmo.de; not tested in the game). The page can use `fo` to treat it as a Basic in play (grouping, Stage 1 pre-evolution of Omanyte, Kabuto, …) |
| `eb` | **new in v37 (R97).** Stage 2 Pokémon only (`st` 2): the Basic of its line = the `evolves_from` of its Stage 1 (`ef`), looked up by name in the **whole** card package (so also when no meta deck plays the Stage 1). Made the same way as `ef` (English name from the card data). Hydreigon `ef` "Zweilous", `eb` "Deino"; Charizard "Charmander"; a Fossil line keeps the Fossil name (Kabutops `ef` "Kabuto", `eb` "Dome Fossil"). Absent when the Stage 1 is not in the package: 1 case of 516 Stage 2 prints today, Galarian Obstagoon (its card data says `evolves_from` "GalarianLinoone", without the space, so `ef` has the same spelling) |
| `mt` | **new in v37 (R97).** any card kind: the English card names that the card's own text names (`card_text`, the ability effect, each attack effect), whole names only (no letter, digit or `_` next to the name), longest name first, each match blanked (so "Mega Charizard Y ex" does not also count "Charizard"), ties in length A–Z; not the card's own name. Absent when empty. Example: Clemont (b1a-068) `["Clemont's Backpack", "Heliolisk", "Magneton"]` |

Note: when a deck has more than 10 groups, a card can be in a group that is not shown. Then `decks` lists that deck,
but no shown list or `alt` of it has the card. On Nov 9 this happens 0 times (no deck has more than 10 groups).

## packs.json (new in v6)

```json
{
  "sets":  { "c1": { "name": "Dual Fusion", "release": "2026-10-29" } },
  "packs": { "c1-pikachu": { "set": "c1", "name": "Pikachu", "img": "c1-pikachu" },
             "pa-shop":    { "set": "pa", "name": "Shop", "img": "promo-a" },
             "pb-booster": { "set": "pb", "name": "Promo-B", "img": "promo-b" } },
  "cards": { "c1-127": ["c1-pikachu"], "a1-110": ["a1-charizard", "a1-mewtwo", "a1-pikachu"] }
}
```

| Field | Meaning |
|---|---|
| `sets[code]` | set name and release date; `code` = the card id prefix (`c1-127` -> `c1`) |
| `packs[packId]` | the pack's set, display name (single-pack sets: the set name, e.g. `Fantastical Parade`), and `img` = file name in `p/` (`p/<img>.webp`) or null |
| `cards[cardId]` | the pack(s) the card comes from. More than 1 = a "shared" card that is in every pack of its set |

Only cards that are on the site are listed (including the `alt` cards). Source: PocketDecks `data/v5/expansions.json`
and the card `pack` field.

## Definitions (from docs/DATA.md in the repo)

- Window (v28; v41 steps): 7, 14 or 21 days up to the build day, not before the current set's release (see "Window"; Standard; not events with "special rules" or "suspended cards";
  8 players or more).
- Lists come from single-deck events only. Best finish = smallest place / players (then place, then newer).
  Top player (v25) = **W − L >= 2, or a place in the top 25 %** of a single-deck event (ties do not count; until v24:
  W > L). The pipeline fetches every decklist with W > L or a top-25 % place.
  A deck without a top player gets 1 "below the cut" list (`bc`).
- Lists that differ by 1 card or less count as the same list (`nu`); the shown lists are the groups with the most
  top players.
- Multi-deck events count for no number of the deck table since v40 (until v39: for `count` and `share` only).
