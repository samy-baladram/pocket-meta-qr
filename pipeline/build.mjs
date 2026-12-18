// Build the "Pocket Meta QR" data files.
// Input : build/input.json (written by pipeline/export.py from data/meta.db):
//         {set, setName, format, summary, span, decks: [{id, count, share, w, l, t, win,
//          rows: [{key, ev, pl, sc, dt, lists: [{cards: [[count, SET, num], ...], energy: [..] | null}]}]}]}
//         rows = best finishes first. energy = as shown by Limitless (null = not shown -> guessed from attack costs).
// Output: site/data.json  (deck table + best list per deck, with energy and QR)
//         site/v/<deckId>.json  (other distinct lists of that deck; loaded by the page only on demand)
//         images.json  (card ids that need a thumbnail + art ids for deck icons)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { createDeckCode, parseDeckCode, getCardDeckBuilderNr } from "ptcgp-deckcode";
import { findCard, attackers, CARDS } from "./common.mjs";
const require = createRequire(import.meta.url);
const QRCode = require("qrcode"); // the QR library that ptcgp-deckcode uses (deckCodeToSVG = QRCode.toString)

const MAX_VARIATIONS = 10;  // lists kept per deck (the page shows them as a carousel with 1 dot per list)
const NEAR = 4;             // R18: lists that differ by this many cards or fewer are 1 group (the others: "tweaks"). Nov 17: 3 (was 2). Dec 1 (owner): 4 (4 changed cards are mostly tech cards)
// R18b (Nov 13, 2026): a group after list 1 is shown only with SHOW_MIN_PLAYERS+ top players, or with 1 top player
// whose finish is in the top SHOW_TOP of an event with SHOW_MIN_EVENT+ players. MAX_VARIATIONS stays the hard limit.
const SHOW_MIN_PLAYERS = 2, SHOW_TOP = 8, SHOW_MIN_EVENT = 32;
const PD = new Map(require("pokemon-tcg-pocket-cards/data/v5/cards.min.json").map((c) => [c.id, c]));
// Dec 18, 2026 (owner): backup card data. A card that PocketDecks does not have yet (a new set on its first days: C2 came
// out Dec 16, PocketDecks had none of it on Dec 18) is taken from the flibustier database (pokemon-tcg-pocket-database,
// also the source of the game ids for the QR codes): name, rarity, Pokémon or Trainer (from the game asset name), and
// type / stage / HP when it has them. No attacks, ability or card text, so no text features for it (energy guess from
// costs, same-text merge, card kinds) until PocketDecks has it; then PocketDecks is used again by itself. fb: 1 marks it.
const FB_RARITY = { C: "◊", U: "◊◊", R: "◊◊◊", RR: "◊◊◊◊", AR: "☆", S: "☆", SR: "☆☆", SAR: "☆☆", SSR: "☆☆", IM: "☆☆☆", UR: "Crown Rare" };
const FB_SETS = new Map((() => { try { return JSON.parse(readFileSync("data/sets.json", "utf8")).sets; } catch { return []; } })()
  .map((x) => [x.code.toLowerCase(), x.release]));
const fbCount = { cards: 0, sets: new Set() };
{
  const extra = new Map(require("pokemon-tcg-pocket-database/dist/cards.extra.json").map((c) => [`${c.set}|${c.number}`, c]));
  const cap = (s) => typeof s === "string" && s ? s[0].toUpperCase() + s.slice(1) : null;
  for (const f of CARDS) {
    const code = f.set.toLowerCase().replace(/^promo-([a-z])$/, "p$1");
    const id = `${code}-${String(f.number).padStart(3, "0")}`;
    if (PD.has(id)) continue;
    const x = extra.get(`${f.set}|${f.number}`) || {}, poke = /^cPK/.test(f.image || "");
    PD.set(id, { id, name: f.name, set_code: code, set_name: null, pack: (f.packs || [])[0] || null,
      release_date: FB_SETS.get(code) || "9999-12-31", type: poke ? "Pokémon" : "Trainer",
      subtype: poke ? cap(x.element) : null, stage: cap(x.stage) || null, evolves_from: x.evolvesFrom || null,
      rarity: /^p[a-z]$/.test(code) ? "Promo" : FB_RARITY[f.rarity] || f.rarity, ex: / ex$/.test(f.name), mega: /^Mega /.test(f.name),
      health: x.health ?? null, retreat: x.retreatCost ?? null, weakness: cap(x.weakness),
      ability: { exists: false, name: null, effect: null }, card_text: null,
      attacks: { 1: { cost: null, name: null, damage: null, effect: null }, 2: { cost: null, name: null, damage: null, effect: null } },
      image: null, fb: 1 });
    fbCount.cards++; fbCount.sets.add(code);
  }
  // Dec 18, 2026 (owner): + the Limitless card page of a backup card (pipeline/limitless_cards.py, cache/): types,
  // attacks with costs, ability, trainer kind and text, stage, HP. Then the energy guess, card kinds and the same-text
  // merge work for it too. Only for backup cards: PocketDecks stays first.
  let lt = {};
  try { lt = JSON.parse(readFileSync("cache/limitless-cards.json", "utf8")); } catch {}
  for (const [id, x] of Object.entries(lt)) {
    const c = PD.get(id);
    if (!c?.fb) continue;
    const { at, name, ...rest } = x;
    Object.assign(c, Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)), { lt: 1 });
    fbCount.lt = (fbCount.lt || 0) + 1;
  }
}
// R16b (Nov 13, 2026): tid + pid of a finish (row.key = "<tid>/<pid>") for the page's link to the Limitless decklist.
const src = (row) => {
  const [tid, pid] = String(row?.key || "").split("/");
  return /^[0-9A-Za-z][0-9A-Za-z_-]{0,63}$/.test(tid) && pid ? { tid, pid } : {};   // Nov 23: any Limitless id, also a named one ("pmpt52"); was 24 hex only
};
// Dec 5, 2026 (owner): count people, not finishes. One player who brings the same list to 3 events is 1 player
// (the page lists that player once, best finish first, with the other events under it). Key = Limitless player id.
// Dec 5, 2026 (owner, later the same day): count RESULTS again ("top results"): a player who reaches the top in 3 events
// has 3 achievements, and the site now says "top results", not "top players". who() = one key for each finish.
const who = (x) => `#${x.idx}:${src(x.row).pid || x.row?.key || ""}:${x.row?.tid || ""}`;
const people = (a) => new Set(a.map(who)).size;
const pdId = (set, num) => `${set.toLowerCase().replace(/^p-/, "p")}-${String(num).padStart(3, "0")}`;
// R24 (Nov 15, 2026): 1 card = same name and same text (ability, trainer text, attacks with cost and damage), so 2 prints
// (alternate art, reprint) count as 1 card in stats.json "cu". Unknown print: its own id.
const cardKey = (id) => {
  const c = PD.get(id);
  if (!c) return id;
  const at = Object.values(c.attacks || {}).filter((x) => x && x.name).map((x) => [x.cost, x.name, x.damage, x.effect]);
  return JSON.stringify([c.name, c.ability?.exists ? [c.ability.name, c.ability.effect] : null, c.card_text || null, at]);
};
const usage = new Map();   // R24: deck id -> Map(card key -> {players, copies, prints: Map(print id -> players)})
const LETTER = { G: "grass", R: "fire", W: "water", L: "lightning", P: "psychic", F: "fighting", D: "darkness", M: "metal" };

function colored(card) {
  const pd = PD.get(pdId(card.set, card.num));
  if (!pd || !pd.attacks) return [];
  const s = Object.values(pd.attacks).map((a) => a.cost || "").join("");
  return [...new Set(s.replace(/[^GRWLPFDM]/g, "").split("").filter(Boolean))];
}
const toList = (raw) => raw.map(([count, set, num]) => ({ count, set, num, name: PD.get(pdId(set, num))?.name ?? "?" }));
// Cards to swap to turn one 20-card list into the other (0 = the same list).
const counts = (list) => list.reduce((m, c) => m.set(pdId(c.set, c.num), (m.get(pdId(c.set, c.num)) || 0) + c.count), new Map());
function swaps(a, b) {
  let d = 0;
  for (const k of new Set([...a.keys(), ...b.keys()])) d += Math.abs((a.get(k) || 0) - (b.get(k) || 0));
  return d / 2;
}

const input = JSON.parse(readFileSync(process.argv[2] || "build/input.json", "utf8"));

// Deck name from the Limitless archetype slug, e.g. "mega-charizard-y-ex-b1a-entei-ex-a4a" -> "Mega Charizard Y ex Entei ex".
// Set-code words (b1a, a4a, c1, ...) are dropped; the other words are matched, longest first, against card names
// (so "mr-mime" -> "Mr. Mime"). Words with no card name are title-cased ("ex" stays lower case).
const slug = (s) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const NAME_BY_SLUG = new Map();
for (const c of PD.values()) if (c.type === "Pokémon" && !NAME_BY_SLUG.has(slug(c.name))) NAME_BY_SLUG.set(slug(c.name), c.name);
function deckName(id) {
  // Promo set codes are 2 words ("p-b"); other set codes are 1 word ("b1a", "c1").
  const words = id.replace(/(^|-)p-[a-z](?=-|$)/g, "$1").split("-").filter((w) => w && !/^[a-z]{1,2}\d+[a-z]?$/.test(w));
  const out = [];
  for (let i = 0; i < words.length;) {
    let j = words.length;
    for (; j > i; j--) if (NAME_BY_SLUG.has(words.slice(i, j).join("-"))) break;
    if (j > i) { out.push(NAME_BY_SLUG.get(words.slice(i, j).join("-"))); i = j; }
    else { out.push(words[i] === "ex" ? "ex" : words[i][0].toUpperCase() + words[i].slice(1)); i++; }
  }
  return out.join(" ");
}

const validEnergy = (e) => (e || []).filter((x) => Object.values(LETTER).includes(x)).slice(0, 3);

// Most common energy (as shown by Limitless) among the deck's decklist pages in the set. Multi-deck pages:
// the list whose Pokémon match the deck name. Returns null when no page of this deck shows the energy.
// Dec 8, 2026: cached per (name, votes array): the same deck's votes were counted again for every list and event list.
const voteCache = new Map();
function energyVote(name, votes) {
  let byName = voteCache.get(votes || null);
  if (!byName) voteCache.set(votes || null, (byName = new Map()));
  if (!byName.has(name)) byName.set(name, energyVoteRaw(name, votes));
  const r = byName.get(name);
  return r ? [...r] : null;
}
function energyVoteRaw(name, votes) {
  const n = new Map();
  for (const page of votes || []) {
    const pick = page.map((x) => ({ e: validEnergy(x.energy), s: attackers(name, toList(x.cards)).length }))
      .filter((x) => x.e.length && x.s > 0).sort((a, b) => b.s - a.s)[0];
    if (pick) { const k = [...pick.e].sort().join(","); n.set(k, (n.get(k) || 0) + 1); }
  }
  const best = [...n.entries()].sort((a, b) => b[1] - a[1])[0];
  return best ? best[0].split(",") : null;
}

// Energy of 1 list (docs/DATA.md 4.5), checked on 593 lists with known energy: 99.2 % correct.
//   1. as shown on its own Limitless decklist page            -> no eg
//   2. else the most common energy of the deck's other pages  -> eg: 2
//   3. else from the attack costs of the first named Pokémon  -> eg: 1
async function variation(name, list, problems, id, scraped, vote) {
  const at = attackers(name, list);
  let energy, guessed = 0;
  if (scraped?.length) {
    energy = validEnergy(scraped);
    if (energy.length !== scraped.length) problems.push(`${id}: unknown energy ${scraped.join("+")}`);
  }
  if (!energy?.length && vote?.length) { energy = vote; guessed = 2; }
  if (!energy?.length) {
    // Guess: colored costs of the first named attacker; the second only when the first has no colored cost.
    // (Adding the second named "ex" was wrong for support Pokémon, e.g. Indeedee ex in Dedenne ex Indeedee ex.)
    guessed = 1;
    let letters = at[0] ? colored(at[0]) : [];
    if (at[1] && !letters.length) letters = colored(at[1]);
    // Fallback: the named Pokémon need only colorless energy -> use the colored costs of the other Pokémon in the list.
    if (!letters.length) letters = [...new Set(list.flatMap((c) => colored(c)))];
    energy = letters.slice(0, 3).map((l) => LETTER[l]);
    // Dec 15, 2026: a deck with only colorless costs (Puppy Pile: Growlithe Magby) -> the first named Pokémon's own
    // type (subtype "Fire" -> fire; not Colorless or Dragon, which have no energy).
    if (!energy.length) {
      const t = at.map((a) => PD.get(pdId(a.set, a.num))?.subtype?.toLowerCase()).find((s) => Object.values(LETTER).includes(s));
      if (t) energy = [t];
    }
  }

  const q = makeQR(list, energy, problems, id);
  return { energy, ...(guessed ? { eg: guessed } : {}), q, art: at.map((a) => pdId(a.set, a.num)), cards: list.map((c) => ({ id: pdId(c.set, c.num), n: c.name, c: c.count })) };
}

// In-game deck code of a 20-card list + energy, as a packed QR (R12, Nov 12, 2026), or null.
// Packed = "<n>:<base64>": the n x n module grid (no quiet zone), row-major, MSB first (bit k = byte k >> 3,
// mask 128 >> (k & 7)), 1 = dark, last byte padded with 0. Same grid as the SVG used before (QRCode, error
// correction M; checked on 30 codes). About 290 characters instead of about 2,800 for the SVG.
// The code is decoded again and must give the same cards. Used for the lists, alt versions and event lists.
function packQR(code) {
  const m = QRCode.create(code, { errorCorrectionLevel: "M" }).modules;
  const n = m.size, by = Buffer.alloc((n * n + 7) >> 3);
  for (let k = 0; k < n * n; k++) if (m.data[k]) by[k >> 3] |= 128 >> (k & 7);
  return `${n}:${by.toString("base64")}`;
}
function makeQR(list, energy, problems, id) {
  const nrs = [];
  for (const c of list) {
    const nr = getCardDeckBuilderNr(findCard(c.set, c.num));
    if (nr == null) { problems.push(`${id}: no game id for ${c.set}-${c.num}`); return null; }
    for (let k = 0; k < c.count; k++) nrs.push(nr);
  }
  if (!energy.length) { problems.push(`${id}: no energy`); return null; }
  if (nrs.length !== 20) return null;
  const code = createDeckCode(nrs, energy);
  const back = parseDeckCode(code);
  if (JSON.stringify([...back.deckBuilderNrs].sort()) !== JSON.stringify([...nrs].sort())) {
    problems.push(`${id}: QR decode mismatch`);
    return null;
  }
  return packQR(code);
}

// R2 (Nov 9, 2026), R18 (Nov 13): the distinct 1- or 2-card changes ("tweaks") inside a group, compared with its representative.
//   in  = cards the change has and the shown list does not; out = cards of the shown list that the change does not have.
//   u   = finishes with that change; pl = the best place among them (members come best place first).
// Sorted by u (high first), then best place. Exact copies are not listed, so nu = exact copies + sum of u.
// R17 helpers: a record "W-L-T" as [w, l, t], the sum of 2 records, and the win rate (deck-table rule).
const rec3 = (sc) => String(sc).split("-").map(Number);
const addRec = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const winRate = ([w, l, t]) => (w + l + t ? (w + 0.5 * t) / (w + l + t) : 0);
// R18: "4th of 69" -> [4, 69].
const placeOf = (pl) => { const m = String(pl).match(/^(\d+)\D+of (\d+)/); return m ? [+m[1], +m[2]] : [Infinity, 0]; };
// R86 (Dec 7, 2026): rows carry place (null = dropped, no final place) and size; older input: from the pl text.
const placeRow = (row) => (row.size != null ? [row.place ?? null, row.size] : placeOf(row.pl));
const placed = (x) => x.row.place !== null;
// R18c/R19/R20: a finish as a fin row [place, players, w, l, t, day, tid, pid] (tid/pid only with a decklist page).
function finRow(x) {
  const t = src(x.row);
  return [...placeRow(x.row), ...x.rec, x.row.dt, ...(t.tid ? [t.tid, t.pid] : [])];   // R86: place null = dropped
}
function changes(g, anyTop = true) {
  const by = new Map();
  g.members.forEach((x, order) => {
    const ins = [], outs = [];
    for (const k of new Set([...g.m.keys(), ...x.m.keys()])) {
      const diff = (x.m.get(k) || 0) - (g.m.get(k) || 0);
      const card = { id: k, n: PD.get(k)?.name ?? "?", c: Math.abs(diff) };
      if (diff > 0) ins.push(card); else if (diff < 0) outs.push(card);
    }
    if (!ins.length && !outs.length) return; // exact copy
    const key = JSON.stringify([ins.map((c) => [c.id, c.c]).sort(), outs.map((c) => [c.id, c.c]).sort()]);
    const e = by.get(key);
    // R21 (Nov 14, 2026): fin = all u finishes of the tweak (members come best place first), as a list's fin.
    // Dec 3, 2026 (owner): t = top players, n = players (any record); members come top players first, so pl / row is a
    // top player's best finish when there is one. fin = the top players' finishes (a tweak with none: its players').
    const top = !anyTop || x.tp;
    if (e) { e.pn.add(who(x)); e.rz = addRec(e.rz, x.rec); if (top) { e.pt.add(who(x)); e.rec = addRec(e.rec, x.rec); e.fin.push(finRow(x)); } else e.fz.push(finRow(x)); }
    else by.set(key, { in: ins, out: outs, k: ins.reduce((t, c) => t + c.c, 0), pt: new Set(top ? [who(x)] : []), pn: new Set([who(x)]), pl: x.row.pl, order, row: x.row,
      rec: top ? [...x.rec] : [0, 0, 0], rz: [...x.rec], fin: top ? [finRow(x)] : [], fz: top ? [] : [finRow(x)] });
  });
  // Dec 5 (owner): t / n = people (top players / all players), not finishes
  for (const e of by.values()) { e.t = e.pt.size; e.n = e.pn.size; delete e.pt; delete e.pn; }
  for (const e of by.values()) { e.u = anyTop ? e.t : e.n; if (!e.t) e.rec = e.rz; if (!e.t && anyTop) { e.z = 1; e.fin = e.fz; } else if (e.fz.length) e.fo = e.fz; delete e.fz; delete e.rz; delete e.t; } // Dec 4: rec = the top players' record (a tweak with none: its players')
  for (const [key, e] of by) if (anyTop && e.z && e.n < 2) by.delete(key);   // a version no top player used: 2+ players
  // R17: rec = [w, l, t] of the u finishes. R18: k = cards changed (1 to 3); sort by k, then u, then win rate, then
  // best place.
  return [...by.values()].sort((a, b) => a.k - b.k || b.u - a.u || b.n - a.n || winRate(b.rec) - winRate(a.rec) || a.order - b.order)
    .map(({ order, ...a }) => a);
}

// R46b (Nov 29, 2026): a list's card signature (sorted "id:count", export.py "all"), and na / ra = the window's
// single-deck players (any record) whose stored list is exactly these cards, and their pairing record (no mirrors).
const sigOf = (m) => [...m].filter(([, n]) => n > 0).map(([k, n]) => `${k}:${n}`).sort().join(",");
function addAll(x, m, all) {
  const sig = sigOf(m);   // Dec 8: once, not once per entry (build time)
  const hit = all.filter((e) => e[0] === sig);
  x.na = hit.length;   // Dec 5 (owner, later): results again (every entry with this list)   // Dec 5, 2026 (owner): people (Limitless player id), not entries; ra = all their games
  x.ra = hit.reduce((r, e) => addRec(r, [e[1], e[2], e[3]]), [0, 0, 0]);
}
const allLog = { lists: 0, under: [] };
const finLog = { lists: 0, diff: [], dropped: 0 };   // R86: fin + fo = na check

// R5 (Nov 9, 2026): a QR code for each alt version. Its list is exact: the shown list - out + in (1-card rule).
// Energy = the shown list's energy; when an added Pokémon needs another type, only the build log says so.
// sc, ev, dt = record, tournament and day of the best finish with that change (like pl).
const altLog = { qr: 0, none: 0, energy: [] };
async function altVersion(a, v, name, problems, id, all) {
  const m = new Map(v.cards.map((c) => [c.id, c.c]));
  for (const c of a.out) m.set(c.id, (m.get(c.id) || 0) - c.c);
  for (const c of a.in) m.set(c.id, (m.get(c.id) || 0) + c.c);
  const list = [...m].filter(([, n]) => n > 0).map(([k, n]) => {
    const [set, num] = k.split("-");
    const s = /^p[a-z]$/.test(set) ? `P-${set[1].toUpperCase()}` : set[0].toUpperCase() + set.slice(1);
    return { count: n, set: s, num: +num, name: PD.get(k)?.name ?? "?" };
  });
  if ([...m.values()].some((n) => n < 0) || list.reduce((t, c) => t + c.count, 0) !== 20) {
    problems.push(`${id}: alt version is not a 20-card list (${a.in.map((c) => c.n)} for ${a.out.map((c) => c.n)})`);
    a.q = null;
  } else {
    for (const c of a.in) {
      const need = colored({ set: list.find((x) => pdId(x.set, x.num) === c.id).set, num: +c.id.split("-")[1] })
        .map((l) => LETTER[l]).filter((e) => !v.energy.includes(e));
      if (need.length) altLog.energy.push(`${name}: +${c.n} needs ${need.join("+")}, list energy ${v.energy.join("+")}`);
    }
    a.q = makeQR(list, v.energy, problems, `${id} (alt)`);
  }
  altLog[a.q ? "qr" : "none"]++;
  addAll(a, m, all);
  if (a.na < a.u) allLog.under.push(`${id} (alt): na ${a.na} < u ${a.u}`);
  a.sc = a.row.sc; a.ev = a.row.ev; a.dt = a.row.dt;
  Object.assign(a, src(a.row));   // R16b: tid + pid of that best finish
  delete a.row;
  return a;
}

// Guard (R4 skipped): Limitless uses 1 print per card. Report when a deck's lists have 2 ids with the same function
// (same name and text), because then lists that differ only by print would be counted as different lists.
const fnKey = (c) => JSON.stringify([c.name, c.type, c.subtype, c.health, c.ability, c.card_text,
  Object.values(c.attacks || {}).map((a) => [a.name, a.cost, a.damage, a.effect])]);
function printGuard(id, lists, problems) {
  const seen = new Map();
  for (const l of lists) for (const c of l) {
    const k = pdId(c.set, c.num), pd = PD.get(k);
    if (!pd) continue;
    const f = fnKey(pd);
    if (seen.has(f) && seen.get(f) !== k) { problems.push(`${id}: 2 prints of the same card (${seen.get(f)}, ${k})`); return; }
    seen.set(f, k);
  }
}

// R10 (Nov 11, 2026): a deck without a list in the window is a "nolist" row (rank place kept on the page).
// Its art and energy: the newest decklist page of the deck in the current set ("sample", any event), the list that
// matches the deck name (energy rule as for lists); else from the slug (named Pokémon + set code, lowest number =
// standard print) and the deck's energy vote or the attack costs of the named Pokémon (can be [] when they need
// only colorless energy).
const pickPage = (name, lists) => (lists || []).map((x) => ({ l: toList(x.cards), energy: x.energy }))
  .filter((x) => x.l.reduce((a, c) => a + c.count, 0) === 20)
  .map((x) => ({ ...x, score: attackers(name, x.l).length })).filter((x) => x.score > 0)
  .sort((a, b) => b.score - a.score)[0] || null;
const SET_WORD = /^([a-z]{1,2}\d+[a-z]?|p-[a-z])$/;
const limitlessSet = (code) => /^p[a-z]$/.test(code) ? `P-${code[1].toUpperCase()}` : code[0].toUpperCase() + code.slice(1);
function slugCards(id) {
  const words = id.replace(/(^|-)p-([a-z])(?=-|$)/g, "$1p@$2").split("-").map((w) => w.replace("@", "-"));
  const out = [];
  for (let i = 0; i < words.length;) {
    if (SET_WORD.test(words[i])) { i++; continue; }
    let j = words.length;
    for (; j > i; j--) if (NAME_BY_SLUG.has(words.slice(i, j).join("-"))) break;
    if (j === i) { i++; continue; }
    const n = NAME_BY_SLUG.get(words.slice(i, j).join("-"));
    // The set code after the name; else the next set code in the slug (1 code for 2 names: "pikachu-ex-pawmot-c1").
    const code = words.slice(j).find((w) => SET_WORD.test(w))?.replace("-", "") ?? null;
    const prints = [...PD.values()].filter((c) => c.name === n && c.type === "Pokémon" && (!code || c.set_code === code))
      .sort((a, b) => (code ? 0 : b.release_date.localeCompare(a.release_date)) || a.id.localeCompare(b.id));
    if (prints[0]) {
      const [set, num] = prints[0].id.split("-");
      out.push({ count: 1, set: limitlessSet(set), num: +num, name: n });
    }
    i = j;
  }
  return out;
}
async function noListInfo(d, name) {
  const page = pickPage(name, d.sample);
  if (page) {
    const v = await variation(name, page.l, [], d.id, page.energy, energyVote(name, d.votes));
    return { art: v.art, energy: v.energy, from: "list" };
  }
  const at = slugCards(d.id);
  let letters = at[0] ? colored(at[0]) : [];
  if (at[1] && !letters.length) letters = colored(at[1]);
  const vote = energyVote(name, d.votes);
  return { art: at.map((a) => pdId(a.set, a.num)), energy: vote || letters.slice(0, 3).map((l) => LETTER[l]), from: "slug" };
}
const nolist = [];

const decks = [], problems = [], images = new Set(), dropped = [], searchDecks = [];
let waiting = 0;
// R9 (Nov 11, 2026): decks with 0.2 % <= share < 0.5 % (input flag "more") go to site/more.json, loaded on tap.
// Only decks with at least 1 list get there (a deck without a list is skipped above, as in data.json). They share
// the global rank order, the v/ files, images, the search index and the event deck info with the data.json decks.
const moreIds = new Set();
rmSync("site/v", { recursive: true, force: true });
mkdirSync("site/v", { recursive: true });

for (const [rank, d] of input.decks.entries()) {
  const { id, count, share, w, l, t, win } = d;
  const name = deckName(id);
  // R17 (Nov 13, 2026): the most-played version represents each group (was R1: the best-placed finish).
  // Step 1: read ALL finishes (rows come best place first) and count the exact versions (the 20 cards by card id):
  //   n = finishes with that version, rec = their combined W-L-T, best = the index of its best-placed finish.
  // Step 2: versions by n (high first), then win rate (deck-table rule), then best place; a version joins the first
  //   group whose representative is NEAR card swaps or less away, else it starts a group and represents it.
  // Step 3 (below): groups by nu, then the group's win rate, then best place; keep MAX_VARIATIONS.
  const members = [];
  let of = 0;
  for (const [idx, row] of d.rows.entries()) {
    const cands = row.lists.map((x) => ({ l: toList(x.cards), energy: x.energy }))
      .filter((x) => x.l.reduce((a, c) => a + c.count, 0) === 20);
    if (!cands.length) { problems.push(`${id}: no valid list for ${row.key}`); continue; }
    // Several lists on 1 page: take the list whose Pokémon best match the deck name.
    const pick = cands.map((x) => ({ ...x, score: attackers(name, x.l).length })).sort((a, b) => b.score - a.score)[0];
    if (pick.score === 0) { problems.push(`${id}: no list on ${row.key} matches the deck name "${name}"`); continue; }
    members.push({ m: counts(pick.l), list: pick.l, energy: pick.energy, row, idx, rec: rec3(row.sc), tp: row.tp ?? (d.bc ? 0 : 1) });
  }
  // Dec 3, 2026 (owner): rows are every finish with a list; tp = a top player (W - L >= 3, export.py). A deck with a top
  // player counts top players (nu, nx, u) and keeps the versions no top player used when 2+ players used them (z: they
  // are marked on the page); a deck with none (Unproven / No top result) counts players and keeps every version.
  const anyTop = members.some((x) => x.tp), cnt = (a) => people(anyTop ? a.filter((x) => x.tp) : a);   // Dec 5: people
  of = cnt(members);
  {   // R24: card usage of the deck's top players (1 per finish with a readable list = "of")
    // R98 (Dec 12, 2026, owner): a deck with no top player (bc 1 / bc 2) counts ALL its players (stats.json "ca")
    // R100 (Dec 12, 2026, owner): every deck also gets "ca" (all its players); "cu" stays the top players only
    const tally = (list) => {
      const u = new Map();
      const seen = new Set();   // Dec 5 (owner): 1 per player (their best finish: rows come best place first)
      for (const x of list) {
        if (seen.has(who(x))) continue; seen.add(who(x));
        const mine = new Map();
        for (const [pid, n] of x.m) {
          const k = cardKey(pid), e = mine.get(k) || { n: 0, prints: [] };
          e.n += n; e.prints.push(pid); mine.set(k, e);
        }
        for (const [k, e] of mine) {
          const c = u.get(k) || { players: 0, copies: 0, prints: new Map() };
          c.players++; c.copies += e.n;
          e.prints.forEach((pid) => c.prints.set(pid, (c.prints.get(pid) || 0) + 1));
          u.set(k, c);
        }
      }
      return { u, n: seen.size };
    };
    const all = tally(members), top = d.bc ? null : tally(members.filter((y) => y.tp));
    usage.set(id, { of: d.bc ? all.n : cnt(members), u: top ? top.u : null, ua: all.u, all: d.bc ? 1 : 0 });
  }
  const versions = new Map();
  for (const x of members) {
    const key = [...x.m].sort(([a], [b]) => a.localeCompare(b)).join(";");
    const v = versions.get(key);
    if (v) { v.members.push(x); v.rec = addRec(v.rec, x.rec); }
    else versions.set(key, { m: x.m, best: x, members: [x], rec: [...x.rec] });
  }
  // a top player's finish first; R86: a placed finish before a dropped one (the list's pl / sc / ev is its result)
  for (const v of versions.values()) v.best = v.members.find((x) => x.tp && placed(x)) || v.members.find((x) => x.tp) ||
    v.members.find(placed) || v.members[0];
  // R86 (Dec 7, 2026, owner): best results first. Before the counts: a list with a top player, then a list with a
  // winning record (W > L), then the others. So many losing players (dropped ones included) never put a list above a
  // list with winning records. On a deck with a top player, the top-player lists come first as before.
  const tier = (ms) => (anyTop && cnt(ms) > 0 ? 0 : ms.some((x) => x.rec[0] > x.rec[1]) ? 1 : 2);
  const order = [...versions.values()].filter((v) => !anyTop || cnt(v.members) > 0 || people(v.members) >= 2)
    .sort((a, b) => tier(a.members) - tier(b.members) || cnt(b.members) - cnt(a.members) || people(b.members) - people(a.members) ||
    winRate(b.rec) - winRate(a.rec) || a.best.idx - b.best.idx);
  const groups = [];
  for (const v of order) {
    const g = groups.find((c) => swaps(c.m, v.m) <= NEAR);
    if (g) { g.members.push(...v.members); g.rec = addRec(g.rec, v.rec); g.bestIdx = Math.min(g.bestIdx, v.best.idx); }
    else groups.push({ list: v.best.list, energy: v.best.energy, m: v.m, row: v.best.row, rep: v,
      members: [...v.members], rec: [...v.rec], bestIdx: v.best.idx });
  }
  groups.forEach((g) => g.members.sort((a, b) => b.tp - a.tp || a.idx - b.idx));   // top players first, best place first (alt pl/sc = best finish)
  if (!groups.length) {
    waiting++;
    const x = await noListInfo(d, name);
    if (!x.art.length) problems.push(`${id}: nolist row without art`);
    x.art.forEach((a) => images.add(a));
    nolist.push({ rank: rank + 1, ...(d.rk0 != null ? { rk0: d.rk0 } : {}), ...(d.nw ? { nw: 1 } : {}), id, name, count, share, win, art: x.art,
      energy: x.energy, more: !!d.more, from: x.from });
    continue;
  }
  printGuard(id, groups.flatMap((g) => g.members.map((x) => x.list)), problems);
  // Step 3: most top players first; then the group's win rate; then its best place. R18b: show list 1 always, then the
  // groups that pass the show rule, at most MAX_VARIATIONS.
  const sorted = groups.map((g, i) => ({ ...g, used: cnt(g.members), np: people(g.members), tr: tier(g.members), i }))
    .sort((a, b) => a.tr - b.tr || b.used - a.used || b.np - a.np || winRate(b.rec) - winRate(a.rec) || a.bestIdx - b.bestIdx);
  const showable = (g) => {
    if (g.used >= SHOW_MIN_PLAYERS || (anyTop && !g.used && g.np >= SHOW_MIN_PLAYERS)) return true;
    const [place, players] = placeRow(g.members[0].row);
    return place != null && place <= SHOW_TOP && players >= SHOW_MIN_EVENT;   // R86: a dropped row is never top 8
  };
  const chosen = [], notShown = [];
  for (const [k, g] of sorted.entries()) {
    if (chosen.length < MAX_VARIATIONS && (k === 0 || showable(g))) chosen.push(g);
    else notShown.push(g);
  }
  if (notShown.length) dropped.push(`${id}: kept ${chosen.length} of ${sorted.length} groups; not shown: ` +
    notShown.map((g) => `${g.used} (${g.members[0].row.sc}, ${g.members[0].row.pl})`).join(", "));

  const vote = energyVote(name, d.votes);
  const vars = [];
  for (const c of chosen) {
    const v = await variation(name, c.list, problems, id, c.energy, vote);
    v.ev = c.row.ev; v.pl = c.row.pl; v.sc = c.row.sc; v.dt = c.row.dt;
    Object.assign(v, src(c.row));   // R16b: tid + pid of the representative finish (Limitless decklist link)
    if (d.bc) {
      // R11b (Nov 11, 2026), R22 (Nov 14): the deck has no top player in the window, so its only list is its best
      // finish with W > L ("close", bc 2) or else its best finish (bc 1). Earlier text: the only list is
      // its best-placed finish. Not a top player: nu = of = 0, no alt.
      v.bc = d.bc === 2 ? 2 : 1; v.bn = d.bn ?? 0;   // R22: bc 2 = close, bn = W > L finishes
      // Dec 3, 2026 (owner): + all its finishes (export.py), grouped as for any deck below: nu / nx / alt count players
      // (not top players). Older input (1 row): nu = 1, no alt.
    }
    v.nu = c.used; // finishes ("top players") in the group: exact copies + 1-card changes
    v.of = of;     // all finishes with a readable list (also those of groups that are not kept)
    v.nx = cnt(c.rep.members);     // R17b: finishes with exactly this list (top players; players on a deck with none)
    v.np = people(c.rep.members);  // Dec 3: players with exactly this list in the rows (any record); Dec 5: people
    if (anyTop && !v.nx) v.z = 1;  // Dec 3: a version no top player used
    const recOf = (ms) => { const t = anyTop && ms.some((x) => x.tp) ? ms.filter((x) => x.tp) : ms; return t.reduce((r, x) => addRec(r, x.rec), [0, 0, 0]); };
    v.rec = recOf(c.rep.members);  // R17b: their combined [w, l, t]; Dec 4: the top players only (all players: na / ra)
    v.grec = recOf(c.members);     // R18c: the combined [w, l, t] of the whole group (exact copies + tweaks); Dec 4: top players only
    addAll(v, new Map(v.cards.map((x) => [x.id, x.c])), d.all || []);   // R46b: na, ra (any record)
    allLog.lists++;
    if (v.na < v.nx) allLog.under.push(`${id}: na ${v.na} < nx ${v.nx}`);
    // R18c, R19 (Nov 14, 2026): ALL finishes with exactly this list, best place first: [place, players, w, l, t, day].
    { const fm = anyTop && v.nx ? c.rep.members.filter((x) => x.tp) : c.rep.members;   // Dec 3: top players' finishes (a version with none: its players')
      if (fm.length >= 2) v.fin = [...fm].sort((a, b) => a.idx - b.idx).map(finRow);
      // Dec 4, 2026 (owner): fo = the other players' finishes (not top players), so the page can list every player with this list
      const fo = anyTop && v.nx ? c.rep.members.filter((x) => !x.tp) : []; if (fo.length) v.fo = [...fo].sort((a, b) => a.idx - b.idx).map(finRow); }
    // R86: every finish with exactly this list is in fin or fo (fin is left out when it has 1 row: the list's own), so
    // for a single-deck list fin + fo = na (all stored lists of the window; checked below)
    finLog.lists++;
    if (c.rep.members.length !== v.na) finLog.diff.push(`${id}: rows ${c.rep.members.length} vs na ${v.na}`);
    finLog.dropped += c.rep.members.filter((x) => !placed(x)).length;
    // R20 (Nov 14, 2026): + tid, pid of each finish (the page links the player's Limitless decklist).
    const alt = changes(c, anyTop);
    if (alt.length) v.alt = await Promise.all(alt.map((a) => altVersion(a, v, name, problems, id, d.all || [])));
    vars.push(v);
  }
  vars.forEach((v) => {
    v.cards.forEach((c) => images.add(c.id));
    (v.alt || []).forEach((a) => [...a.in, ...a.out].forEach((c) => images.add(c.id)));
  });
  if (vars.length > 1) writeFileSync(`site/v/${id}.json`, JSON.stringify({ id, vars: vars.slice(1).map(({ art, ...v }) => v) }));
  // For the search index (R6): every finish of the deck (all groups) and the shown lists + alt versions.
  // R11: top players only. R98 (Dec 12, 2026, owner): a deck with no top player (bc 1 / bc 2) joins with ALL its
  // players' finishes, flagged (all: 1 -> a 4th value 1 in its search.json entries; it adds 0 to the card's u).
  searchDecks.push({ id, all: d.bc ? 1 : 0,
    finishes: groups.flatMap((g) => g.members.filter((x) => d.bc || x.tp).map((x) => x.m)),
    shown: vars.map((v) => new Map(v.cards.map((c) => [c.id, c.c]))),
    altIn: vars.flatMap((v) => (v.alt || []).flatMap((a) => a.in.map((c) => c.id))) });
  const { art, ...best } = vars[0];
  // R14: rk0 = rank 24 h before this build (0 = not in the list then); nw = first time in the list in the last 72 h.
  const nl = (d.all || []).length;   // R46b: the deck's single-deck entries of the window with a stored list
  decks.push({ id, rank: rank + 1, ...(d.rk0 != null ? { rk0: d.rk0 } : {}), ...(d.nw ? { nw: 1 } : {}), name, count, share, w, l, t, win, art,
    nv: vars.length, ...best, nl, ...(d.brk ? { brk: d.brk } : {}) });   // R33: brk = [[tid, place, players, event], ...]
  if (d.more) moreIds.add(id);
}

// Time span and size of the data window (all tournaments of the window, not only the shown lists).
const data = { updatedAt: new Date().toISOString(), set: input.set, setName: input.setName || "", format: input.format,
  window: input.window, span: input.span, summary: input.summary,
  decks: decks.filter((d) => !moreIds.has(d.id)), more: moreIds.size,
  // R33 (Nov 23, 2026): Breakout decks (under 0.2 % share, a top-8 finish at a 128+ player event; in more.json): their
  // best finish each, best first (place, then the bigger event), so the Meta tab can show them before more.json loads.
  ...(() => {
    const b = decks.filter((d) => d.brk).map((d) => ({ id: d.id, name: d.name, art: d.art, tid: d.brk[0][0],
      place: d.brk[0][1], players: d.brk[0][2], ev: d.brk[0][3] })).sort((a, z) => a.place - z.place || z.players - a.players);
    return b.length ? { brk: b } : {};
  })(),
  nolist: nolist.filter((x) => !x.more).map(({ more, from, ...x }) => x),
  ...(input.changedAt ? { changedAt: input.changedAt } : {}),
  // R15a: release day of the current set (the newest set Limitless lists).
  ...(input.setRelease ? { setRelease: input.setRelease } : {}),
  // R25 (Nov 15, 2026): adaptive window: wd = length in days, wr = "late" (widened) / "early" (cut at the set release),
  // wch = 1 when the window start moved by more than 1 day since yesterday, bige = [tid, %] of a big event.
  ...(input.win ? { wd: input.win.wd, ...(input.win.wr ? { wr: input.win.wr } : {}), ...(input.win.wch ? { wch: 1 } : {}),
    ...(input.win.bige ? { bige: input.win.bige } : {}) } : {}),
  // R87 (Dec 8, 2026): launch hold of a new set: {set, name, release, at}; the page shows the old set until `at`.
  ...(input.nx ? { nx: input.nx } : {}) };
if (input.win) console.log(`window: ${input.win.start} .. ${input.win.end}, wd ${input.win.wd}` +
  `${input.win.wr ? ` (${input.win.wr})` : ""}${input.win.wch ? ", changed (wch)" : ""}, ${input.win.players} players` +
  (input.win.bige ? `; big event ${input.win.bige[0]}: ${input.win.bige[1]} % of the players` : "") +
  (input.nx ? `; R87 hold: ${input.nx.set} shows from ${input.nx.at}` : ""));
// R13b (Nov 12, 2026): the single-deck event of the window that reached the site last (largest at, then latest ts).
{
  const ev = [...(input.events || [])].filter((e) => e.at)
    .sort((a, b) => b.at.localeCompare(a.at) || b.ts.localeCompare(a.ts))[0];
  if (ev) data.latest = { tid: ev.tid, name: ev.name, players: ev.players, ts: ev.ts, at: ev.at, dt: ev.dt };
}
writeFileSync("site/data.json", JSON.stringify(data));
writeFileSync("site/more.json", JSON.stringify({ updatedAt: data.updatedAt, window: input.window, min: 0.2,
  decks: decks.filter((d) => moreIds.has(d.id)),
  nolist: nolist.filter((x) => x.more).map(({ more, from, ...x }) => x) }));

// R94 (Dec 10, 2026, deck builder): the kind of a card, from the PocketDecks card data. k: p Pokémon, i Item, t Tool,
// s Supporter, d Stadium; Pokémon: st 0 / 1 / 2 (Basic / Stage 1 / Stage 2), ef (evolves from, "" for a Basic),
// ty (type, lower case), ex: 1, mg: 1. Fossil Items ("Play this card as if it were a ... Basic ... Pokémon"): fo: 1.
// R97 (Dec 12, 2026): eb on a Stage 2 = the evolves_from of its Stage 1 (looked up by name in the whole card package; the
// Basic that Rare Candy needs; a Fossil line keeps the Fossil name); mt = the card names that the card's own text names
// (card_text, ability, attack effects; whole names, longest first, each match blanked; not its own name).
const KIND = { Item: "i", Tool: "t", Supporter: "s", Stadium: "d" };
const S1_FROM = new Map();   // Stage 1 name -> its evolves_from (the most common one over the prints)
{
  const votes = new Map();
  for (const c of PD.values()) {
    if (c.type !== "Pokémon" || c.stage !== "Stage 1" || !c.evolves_from) continue;
    const v = votes.get(c.name) || new Map(); v.set(c.evolves_from, (v.get(c.evolves_from) || 0) + 1); votes.set(c.name, v);
  }
  for (const [n, v] of votes) S1_FROM.set(n, [...v].sort((a, b) => b[1] - a[1])[0][0]);
}
const ALL_NAMES = [...new Set([...PD.values()].map((c) => c.name))].sort((a, b) => b.length - a.length || (a < b ? -1 : a > b ? 1 : 0));   // ties: A-Z (stable order)
const NAME_RE = new Map(ALL_NAMES.map((n) => [n, new RegExp(`(?<![\\p{L}\\p{N}_])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "gu")]));
function cardText(c) {
  const t = [c.card_text || "", c.ability?.effect || ""];
  for (const a of Object.values(c.attacks || {})) t.push(a?.effect || "");
  return t.join(" ");
}
function namesInText(c) {
  let t = cardText(c);
  const found = [];
  for (const n of ALL_NAMES) {
    if (n === c.name) continue;
    const re = NAME_RE.get(n); re.lastIndex = 0;
    if (re.test(t)) { found.push(n); t = t.replace(re, " "); }
  }
  return found;
}
function cardKind(cid) {
  const c = PD.get(cid);
  if (!c) return {};
  const mt = namesInText(c);
  const mtf = mt.length ? { mt } : {};
  if (c.type === "Pokémon") {
    const st = { Basic: 0, "Stage 1": 1, "Stage 2": 2 }[c.stage] ?? 0;
    const eb = st === 2 && c.evolves_from ? S1_FROM.get(c.evolves_from) : undefined;
    return { k: "p", st, ef: c.evolves_from || "", ...(eb ? { eb } : {}),
      ty: String(c.subtype || "").toLowerCase(), ...(c.ex ? { ex: 1 } : {}), ...(c.mega ? { mg: 1 } : {}), ...mtf };
  }
  const k = KIND[c.subtype];
  if (!k) return mtf;
  return { k, ...(k === "i" && /as if it were an? .*Basic.*Pokémon/.test(c.card_text || "") ? { fo: 1 } : {}), ...mtf };
}
// R6 (Nov 9, 2026): card index for the page's search -> site/search.json (loaded when the search box opens).
// Cards = every card id in a shown list or an alt version ("in" card) of any deck on the page.
// Per card and deck: [deckId, usual copies, top players]. Top players = the deck's finishes in the window whose
// list has the card (all groups, also those not shown: the same population as "of"). Usual copies = the copies in
// the deck's most used shown list that has the card, else the most common count among those finishes.
// Only decks with at least 1 such finish are listed.
{
  const idsOf = (L) => new Set(L.flatMap((d) => [...d.shown.flatMap((m) => [...m.keys()]), ...d.altIn]));
  const topIds = idsOf(searchDecks.filter((d) => !d.all)), ids = new Set([...topIds, ...idsOf(searchDecks.filter((d) => d.all))]);
  const cards = [];
  for (const cid of ids) {
    const per = [];
    for (const d of searchDecks) {
      if (!d.all && !topIds.has(cid)) continue;   // R98: a card that only no-top-player decks show keeps u 0 (top part as before)
      const counts = d.finishes.map((m) => m.get(cid) || 0).filter((n) => n > 0);
      if (!counts.length) continue;
      let copies = d.shown.find((m) => m.has(cid))?.get(cid);
      if (copies == null) {
        const freq = new Map();
        counts.forEach((n) => freq.set(n, (freq.get(n) || 0) + 1));
        copies = [...freq].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0];
      }
      per.push(d.all ? [d.id, copies, counts.length, 1] : [d.id, copies, counts.length]);
    }
    // top-player entries first, then the R98 all-player entries (4 values); each by players, then id
    per.sort((a, b) => (a.length - b.length) || b[2] - a[2] || a[0].localeCompare(b[0]));
    cards.push({ id: cid, n: PD.get(cid)?.name ?? "?", u: per.reduce((t, x) => t + (x[3] ? 0 : x[2]), 0), decks: per, ...cardKind(cid) });
  }
  cards.sort((a, b) => b.u - a.u || a.id.localeCompare(b.id));
  writeFileSync("site/search.json", JSON.stringify({ cards }));
  const noImg = cards.filter((c) => !images.has(c.id)).map((c) => c.id);
  if (noImg.length) problems.push(`search: cards without an image: ${noImg.join(", ")}`);
  const noKind = cards.filter((c) => !c.k || (c.k === "p" && !c.ty)).map((c) => c.id);
  // Dec 18: a backup card (fb) has no type or trainer kind until PocketDecks has it: a note, not a problem
  const fbNoKind = noKind.filter((id) => PD.get(id)?.fb), realNoKind = noKind.filter((id) => !PD.get(id)?.fb);
  if (fbNoKind.length) console.log(`search: backup cards without a kind yet (no PocketDecks data): ${fbNoKind.length}`);
  if (realNoKind.length) problems.push(`search: cards without a kind (R94): ${realNoKind.join(", ")}`);
  console.log(`search.json: ${cards.length} cards, ${cards.reduce((t, c) => t + c.decks.length, 0)} card-deck pairs`);
}
// R8 (Nov 10, 2026): "Latest Events" tab -> site/events.json (event list) + site/t/<tid>.json (lists of 1 event).
// Single-deck events of the window, newest first. Each public list: same cards / energy / eg / QR rules as the deck
// lists (energy shown on its page, else the deck's vote, else attack costs). Every card id goes into the image set.
const eventLog = { events: 0, lists: 0, qr: 0, none: 0 };
{
  rmSync("site/t", { recursive: true, force: true });
  mkdirSync("site/t", { recursive: true });
  const shown = new Map(decks.map((d) => [d.id, d]));
  const nolistOf = new Map(nolist.map((x) => [x.id, x]));
  const votesOf = new Map([...input.decks.map((d) => [d.id, d.votes]),
    ...Object.entries(input.samples || {}).map(([k, v]) => [k, v.votes])]);
  // Pick the list of a decklist page that matches the deck name (pages of single-deck events have 1 list).
  const pickList = (name, lists) => lists.map((x) => ({ l: toList(x.cards), energy: x.energy }))
    .filter((x) => x.l.reduce((a, c) => a + c.count, 0) === 20)
    .map((x) => ({ ...x, score: attackers(name, x.l).length })).sort((a, b) => b.score - a.score)[0] || null;
  const info = new Map(); // deckId -> { name, art, energy }
  async function deckInfo(arch) {
    if (info.has(arch)) return info.get(arch);
    const name = deckName(arch);
    let r = { name, art: [], energy: [] };
    if (shown.has(arch)) r = { name, art: shown.get(arch).art, energy: shown.get(arch).energy };
    else if (nolistOf.has(arch)) r = { name, art: nolistOf.get(arch).art, energy: nolistOf.get(arch).energy };
    else {
      const pick = pickList(name, input.samples?.[arch]?.lists || []);
      if (pick) {
        const v = await variation(name, pick.l, [], arch, pick.energy, energyVote(name, votesOf.get(arch)));
        r = { name, art: v.art, energy: v.energy };
      } // Dec 4, 2026: else its art comes from the event's own list (below)
    }
    r.art.forEach((a) => images.add(a));
    info.set(arch, r);
    return r;
  }
  const out = [];
  for (const ev of input.events || []) {
    const lists = [];
    for (const e of ev.entries) {
      const name = e.deck ? deckName(e.deck) : "";
      const pick = pickList(name, e.lists);
      if (!pick) { problems.push(`events: no valid list for ${ev.tid}/${e.pid}`); continue; }
      const v = await variation(name, pick.l, problems, `${ev.tid}/${e.pid}`, pick.energy,
        e.deck ? energyVote(name, votesOf.get(e.deck)) : null);
      if (e.deck) { const r = await deckInfo(e.deck); if (!r.art.length && v.art && v.art.length) { r.art = v.art; r.energy = r.energy.length ? r.energy : v.energy; v.art.forEach((a) => images.add(a)); } } // Dec 4, 2026: every list is in the event file now (rare decks: the art of their own list)
      v.cards.forEach((c) => images.add(c.id));
      lists.push({ pl: e.pl, place: e.place, deck: e.deck, sc: e.sc, p: e.p, pid: e.pid, energy: v.energy,
        ...(v.eg ? { eg: v.eg } : {}), cards: v.cards, q: v.q });
      eventLog[v.q ? "qr" : "none"]++;
    }
    writeFileSync(`site/t/${ev.tid}.json`, JSON.stringify({ tid: ev.tid, lists }));
    for (const [arch] of ev.top) await deckInfo(arch);
    let win = null;
    if (ev.win?.deck) {
      const w1 = lists.find((x) => x.pl === 1);
      const d = await deckInfo(ev.win.deck);
      win = { deck: ev.win.deck, name: d.name, art: w1 && w1.deck === ev.win.deck ? attackersArt(d.name, w1.cards) || d.art : d.art,
        energy: w1 ? w1.energy : d.energy, sc: ev.win.sc };
    }
    out.push({ tid: ev.tid, name: ev.name, dt: ev.dt, ts: ev.ts, at: ev.at, players: ev.players, ...(ev.kn != null ? { kn: ev.kn } : {}), url: ev.url, nl: lists.length, win, top: ev.top });   // R110: kn = players with a known deck (only when < players)
    eventLog.events++; eventLog.lists += lists.length;
  }
  const deckMap = Object.fromEntries([...info].sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync("site/events.json", JSON.stringify({ updatedAt: new Date().toISOString(), window: input.window,
    ...(input.changedAt ? { changedAt: input.changedAt } : {}), events: out, decks: deckMap }));
}
// Art (1-2 card ids of the named Pokémon) of an event list, from its cards ({id, n, c}).
function attackersArt(name, cards) {
  const list = cards.map((c) => {
    const [set, num] = c.id.split("-");
    const s = /^p[a-z]$/.test(set) ? `P-${set[1].toUpperCase()}` : set[0].toUpperCase() + set.slice(1);
    return { count: c.c, set: s, num: +num, name: c.n };
  });
  const at = attackers(name, list).map((a) => pdId(a.set, a.num));
  return at.length ? at : null;
}

const displayOf = new Map(), statsLog = { prints: {} };
// R16c (Nov 13, 2026): keep the images of every card in every stored decklist (input.allCards), not only today's
// cards, so old share links still show their cards. Rebuilt from the data, so a lost image cache only costs time.
const keepImg = new Set(images);
for (const [set, num] of input.allCards || []) { const id = pdId(set, num); if (PD.has(id)) keepImg.add(id); }

// R16a (Nov 13, 2026): site/cards.json = card id <-> in-game deck number, for the page's share links.
// One row per print with a number; the "display print" of each number carries the name: the print the site's
// lists use (it has a c/ image), else the lowest rarity, then the oldest release.
{
  const RANK = { "◊": 1, "◊◊": 2, "◊◊◊": 3, "◊◊◊◊": 4 }, rows = [], base = new Map();
  for (const c of PD.values()) {
    const [s, n] = c.id.split("-");
    const set = /^p[a-z]$/.test(s) ? `P-${s[1].toUpperCase()}` : s[0].toUpperCase() + s.slice(1);
    const nr = getCardDeckBuilderNr(findCard(set, +n));
    if (nr == null) continue;
    rows.push([nr, c.id, c.name]);
    const rk = [keepImg.has(c.id) ? 0 : 1, RANK[c.rarity] ?? 9, c.release_date || "9999", c.id];
    const b = base.get(nr);
    if (!b || rk.join("|") < b.rk.join("|")) base.set(nr, { id: c.id, rk });
  }
  for (const [nr, b] of base) displayOf.set(nr, b.id);   // R24: display print per game number
  rows.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
  writeFileSync("site/cards.json", JSON.stringify({ v: 1,
    c: rows.map(([nr, id, n]) => (base.get(nr).id === id ? [nr, id, n] : [nr, id])) }));
  console.log(`cards.json: ${rows.length} prints, ${base.size} game numbers, ` +
    `${[...base.values()].filter((b) => keepImg.has(b.id)).length} display prints with an image; images kept: ${keepImg.size}`);
}
// R24 (Nov 15, 2026): site/stats.json for the deck sheet (loaded on the first open): per deck the 7-day trend (export.py),
// the matchups against the top decks (export.py) and the card usage of its top players ("cu": [display print id,
// players, average copies among them], players high first). A card = all prints with the same name and text; its id =
// the cards.json display print of its most-played print. The ids join the image set (c/ image, packs.json).
{
  const nrOf = (pid) => {
    const [s, n] = pid.split("-");
    const set = /^p[a-z]$/.test(s) ? `P-${s[1].toUpperCase()}` : s[0].toUpperCase() + s.slice(1);
    return getCardDeckBuilderNr(findCard(set, +n));
  };
  const out = { v: 1, days: input.trendDays, wdays: input.wdays || [], top: input.top, d: {} };   // Dec 6: wdays = the days of the window (dy)
  let merged = 0;
  for (const d of input.decks) {
    const e = { tr: d.tr };
    if (d.dy) e.dy = d.dy;   // Dec 6 (owner): per day of the window: s share, w win rate, g games, n entries, m / u Master / Ultra results
    if (d.mu?.length) e.mu = d.mu;
    const us = usage.get(d.id);
    const rowsOf = (u, key) => {
      const r = [...u.values()].map((c) => {
        const main = [...c.prints].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
        const nr = nrOf(main), disp = (nr != null && displayOf.get(nr)) || main;
        if (c.prints.size > 1 && (key === "cu" || !us.u)) merged++;   // counted once per deck (as before R100)
        images.add(disp);
        return [disp, c.players, Math.round((c.copies / c.players) * 10) / 10, [...c.prints.keys()]];
      }).sort((a, b) => b[1] - a[1] || b[2] - a[2] || a[0].localeCompare(b[0]));
      if (key === "cu" || !statsLog.prints[d.id]) statsLog.prints[d.id] = r.filter((c) => c[3].length > 1).map((c) => `${c[0]} <- ${c[3].join("+")}`);
      return r.map(([id, n, avg]) => [id, n, avg]);
    };
    if (us && us.of) {   // R98: a deck with no top player writes "ca" (all players), never "cu"; R100: every deck writes "ca"
      if (us.u && us.u.size) e.cu = rowsOf(us.u, "cu");
      if (us.ua && us.ua.size) e.ca = rowsOf(us.ua, "ca");
    }
    out.d[d.id] = e;
  }
  writeFileSync("site/stats.json", JSON.stringify(out));
  statsLog.merged = merged;
  console.log(`stats.json: ${Object.keys(out.d).length} decks, ${input.trendDays[0]} .. ${input.trendDays.at(-1)}, top ${out.top.length}; ` +
    `${Object.values(out.d).filter((x) => x.mu).length} with matchups, ${Object.values(out.d).filter((x) => x.cu).length} with card usage (+ ${Object.values(out.d).filter((x) => x.ca && !x.cu).length} all-player "ca" only; "ca" on ${Object.values(out.d).filter((x) => x.ca).length}), ` +
    `${merged} card rows from 2+ prints; ${JSON.stringify(out).length} bytes`);
}

// Booster packs of the cards on the site (PocketDecks expansions.json) -> site/packs.json + images.json "packs".
// A card from "Shared(<set>)" is in every pack of its set. Single-pack sets: the card's pack is the set name.
// Promo "packs" without an image (shop, missions, ...) use the promo set logo (promo-a, promo-b) when it exists.
const PACK_IMG = "https://raw.githubusercontent.com/PocketDecks/pokemon-tcg-pocket-cards/refs/heads/main/images/webp/packs";
const PROMO_LOGO = { pa: "promo-a", pb: "promo-b" };
// Dec 19, 2026 (owner): a Promo-B / Promo-C card gets its promo pack volume ("B Series Vol. 3" -> pb-promov3) from
// flibustier (PocketDecks gives only "Promo-B" for all of them). Image: PocketDecks' volume art (pb-promov1 ...),
// else the promo set logo (images.py "alt"). A card with no volume in flibustier keeps the set pack (pb-booster).
const PROMO_VOL = new Map(CARDS.filter((f) => /^promo-[bc]$/i.test(f.set)).map((f) => {
  const v = (f.packs || []).map((p) => /^([A-Z]) Series Vol\. (\d+)$/.exec(p)).find(Boolean);
  return [`p${f.set.slice(-1).toLowerCase()}-${String(f.number).padStart(3, "0")}`, v && { n: +v[2], name: v[0] }];
}).filter(([, v]) => v));
const EXP = new Map(require("pokemon-tcg-pocket-cards/data/v5/expansions.min.json").map((e) => [e.id, e]));
const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const packsOut = { sets: {}, packs: {}, cards: {} }, packImg = new Map(), packAlt = new Map();
for (const id of [...images].sort()) {
  const c = PD.get(id), e = c && EXP.get(c.set_code);
  if (!e && c?.fb) continue;   // Dec 18: a backup card (no PocketDecks set data yet): no pack until PocketDecks has it
  if (!e) { problems.push(`packs: no set data for ${id}`); continue; }
  const P = e.packs || [];
  let ids;
  if (/^Shared\(/.test(c.pack)) ids = P.map((p) => p.id);
  else if (PROMO_VOL.has(id)) ids = [`${e.id}-promov${PROMO_VOL.get(id).n}`];
  else {
    const hit = P.find((p) => norm(p.name) === norm(c.pack));
    ids = hit ? [hit.id] : P.length === 1 ? [P[0].id] : [`${e.id}-${norm(c.pack)}`];
  }
  packsOut.cards[id] = ids;
  packsOut.sets[e.id] ??= { name: e.name, release: e.release_date };
  for (const pid of ids) {
    if (packsOut.packs[pid]) continue;
    const p = P.find((x) => x.id === pid);
    // Image: the data link; else the file named like the pack id (promo volumes); else the promo set logo.
    const url = p?.image || (/^pa-promov\d+$/.test(pid) && pid !== "pa-promov14" ? `${PACK_IMG}/${pid}.webp` : null);
    const vol = !p && /-promov\d+$/.test(pid) && e.id !== "pa";   // Dec 19: a Promo-B / Promo-C volume (not in PocketDecks' pack list)
    const vurl = vol && PROMO_LOGO[e.id] ? `${PACK_IMG}/${pid}.webp` : null;   // Promo-C: no art, no logo yet
    const file = url || vurl ? pid : PROMO_LOGO[e.id] || null;
    if (file) packImg.set(file, url || vurl || `${PACK_IMG}/${file}.webp`);
    if (vurl && PROMO_LOGO[e.id]) packAlt.set(pid, `${PACK_IMG}/${PROMO_LOGO[e.id]}.webp`);
    const name = vol ? PROMO_VOL.get(id).name : p?.name === "Booster" || !p ? (P.length === 1 && p ? e.name : c.pack) : p.name;
    packsOut.packs[pid] = { set: e.id, name, img: file };
  }
}
writeFileSync("site/packs.json", JSON.stringify(packsOut));
writeFileSync("images.json", JSON.stringify({
  cards: [...keepImg].map((id) => ({ id, url: PD.get(id)?.image })),
  art: [...new Set(decks.flatMap((d) => d.art))],
  packs: [...packImg].map(([id, url]) => ({ id, url, ...(packAlt.has(id) ? { alt: packAlt.get(id) } : {}) })),
}));
const nvars = decks.reduce((a, d) => a + d.nv, 0);
{ // R14 summary: rank changes against 24 h ago
  const all = [...decks, ...nolist], up = all.filter((d) => d.rk0 && d.rk0 > d.rank).length;
  const down = all.filter((d) => d.rk0 && d.rk0 < d.rank).length, same = all.filter((d) => d.rk0 === d.rank).length;
  console.log(`rank 24 h ago (rk0, ${input.rk0At}): ${up} up, ${down} down, ${same} same, ` +
    `${all.filter((d) => !d.rk0).length} not in the list then; new (nw): ` +
    (all.filter((d) => d.nw).map((d) => `${d.rank} ${d.name}`).join("; ") || "none"));
}
if (waiting) console.log(`${waiting} decks have no list in the window (nolist rows, R10): ` +
  nolist.map((x) => `${x.rank} ${x.name} [${x.art.join(",")}] ${x.energy.join("+")} (${x.from})`).join("; "));
console.log(`more.json: ${moreIds.size} decks (of ${input.decks.filter((d) => d.more).length} with 0.2-0.5 % share), ` +
  `${decks.filter((d) => moreIds.has(d.id)).reduce((a, d) => a + d.nv, 0)} lists`);
{
  const all = decks.flatMap((d) => [d, ...(existsSync(`site/v/${d.id}.json`) ? JSON.parse(readFileSync(`site/v/${d.id}.json`, "utf8")).vars : [])]);
  const k = (e) => all.filter((v) => (v.eg || 0) === e).length;
  console.log(`energy of ${all.length} lists: ${k(0)} shown by Limitless, ${k(2)} from other lists of the deck, ${k(1)} from attack costs`);
}
console.log(`decks: ${decks.length}, lists: ${nvars}, unique cards: ${images.size}; below the cut (bc): ` +
  (decks.filter((d) => d.bc).map((d) => `${d.rank} ${d.name} ${d.pl} ${d.sc}`).join("; ") || "none"));
console.log(`events: ${eventLog.events} events, ${eventLog.lists} lists (${eventLog.qr} with QR, ${eventLog.none} without)`);
console.log(`alt versions: ${altLog.qr} with QR, ${altLog.none} without QR` +
  (altLog.energy.length ? `; energy notes:\n  ${altLog.energy.join("\n  ")}` : "; energy notes: none"));
console.log(`R46 na/ra: ${allLog.lists} lists, ${input.decks.reduce((t, d) => t + (d.all || []).length, 0)} stored single-deck lists in the window; ` +
  `na < nx: ${allLog.under.length ? allLog.under.join("; ") : "none"}`);
if (allLog.under.length) problems.push(`R46: ${allLog.under.length} lists with na < nx`);
console.log(`R86 rows: ${finLog.lists} lists, fin + fo = na: ${finLog.lists - finLog.diff.length}, dropped rows ${finLog.dropped}` +
  (finLog.diff.length ? `; differ: ${finLog.diff.join("; ")}` : ""));
if (dropped.length) console.log("decks with more groups than kept:\n  " + dropped.join("\n  "));
if (fbCount.cards) console.log(`backup card data (flibustier, not in PocketDecks yet): ${fbCount.cards} cards of ${[...fbCount.sets].sort().join(", ")}; with Limitless card text: ${fbCount.lt || 0}; used on the site: ${[...keepImg].filter((id) => PD.get(id)?.fb).length} (with text: ${[...keepImg].filter((id) => PD.get(id)?.lt).length})`);
console.log("problems:", problems.join("; ") || "none");
for (const d of decks) console.log(d.rank, d.name, `(${d.nv} lists)`, "->", d.energy.join("+"));
