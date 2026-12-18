"""Card text from Limitless for backup cards (Dec 18, 2026, owner).

A card that PocketDecks does not have yet (a new set on its first days) gets its name and game id from flibustier
(build.mjs, "backup card data"), but flibustier has no attacks, abilities or card text. This step reads them from
the Limitless card page (https://pocket.limitlesstcg.com/cards/<SET>/<number>): types (2 for a dual-type card), HP,
stage, evolves from, ability, attacks with energy cost (the same letters as PocketDecks: G R W L P F D M C), trainer
kind and text, weakness, retreat. build.mjs uses them for these cards only (energy guess from attack costs, card
kinds, same-text merge). When PocketDecks has the card, this file is not used for it any more.

In:  build/input.json "allCards" (every card of a stored list), PocketDecks cards.min.json (node_modules)
Out: cache/limitless-cards.json {card id: {...}} (kept in the image cache between runs; a card is read again after
     7 days). One request every 3 s; at most MAX_NEW cards per run. A failure never stops the build.
"""
import html, json, os, re, sys, time, urllib.request

PD_FILE = "node_modules/pokemon-tcg-pocket-cards/data/v5/cards.min.json"
OUT = "cache/limitless-cards.json"
URL = "https://pocket.limitlesstcg.com/cards/{set}/{num}"
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
MAX_NEW, PAUSE, REREAD_DAYS = 120, 3, 7


def pd_id(s, n):
    s = s.lower()
    s = "p" + s[2:] if s.startswith("p-") else s
    return f"{s}-{int(n):03d}"


def text(fragment):
    """HTML fragment -> plain text ("[W]" for an energy symbol in a text)."""
    t = re.sub(r"<[^>]+>", "", fragment or "")
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


def parse(page):
    m = re.search(r'<div class="card-details">(.*?)<div class="card-text-section card-text-artist"', page, re.S)
    if not m:
        raise ValueError("no card-details block")
    b = m.group(1)
    name = text(re.search(r'<span class="card-text-name">(.*?)</span>', b, re.S).group(1))
    title = text(re.search(r'<p class="card-text-title">(.*?)</p>', b, re.S).group(1))
    kind = text(re.search(r'<p class="card-text-type">(.*?)</p>', b, re.S).group(1))
    parts = [p.strip() for p in kind.split(" - ")]
    c = {"name": name}
    if parts[0] == "Pokémon":
        rest = title[len(name):].strip(" -")
        tm = re.match(r"(.+?) - (\d+) HP", rest)
        types = tm.group(1).split("/") if tm else []
        c.update(type="Pokémon", subtype=types[0] if types else None, subtype_2=types[1] if len(types) > 1 else None,
                 health=int(tm.group(2)) if tm else None, stage=parts[1] if len(parts) > 1 else None,
                 evolves_from=parts[2].replace("Evolves from ", "") if len(parts) > 2 else None)
        ab = re.search(r'<p class="card-text-ability-info">(.*?)</p>\s*<p class="card-text-ability-effect">(.*?)</p>', b, re.S)
        c["ability"] = ({"exists": True, "name": text(ab.group(1)).replace("Ability: ", ""), "effect": text(ab.group(2))}
                        if ab else {"exists": False, "name": None, "effect": None})
        attacks = {}
        for k, a in enumerate(re.finditer(r'<p class="card-text-attack-info">(.*?)</p>\s*<p class="card-text-attack-effect">(.*?)</p>', b, re.S), 1):
            cost = re.search(r'<span class="ptcg-symbol">([A-Z]*)</span>', a.group(1))
            info = text(re.sub(r'<span class="ptcg-symbol">[A-Z]*</span>', "", a.group(1)))
            dm = re.match(r"(.*?)\s+(\d+[+x×]?)$", info)
            attacks[str(k)] = {"cost": (cost.group(1) if cost else "") or None, "name": dm.group(1) if dm else info,
                               "damage": int(re.sub(r"\D", "", dm.group(2))) if dm else None,
                               "effect": text(a.group(2)) or None}
        for k in ("1", "2"):
            attacks.setdefault(k, {"cost": None, "name": None, "damage": None, "effect": None})
        c["attacks"] = attacks
        w = re.search(r"Weakness: ([A-Za-z]+)", text(b))
        r = re.search(r"Retreat: (\d+)", text(b))
        c.update(weakness=w.group(1) if w else None, retreat=int(r.group(1)) if r else None, card_text=None)
    else:
        sub = parts[1] if len(parts) > 1 else None
        sections = re.findall(r'<div class="card-text-section">(.*?)</div>', b, re.S)
        body = [text(s) for s in sections if "card-text-title" not in s and "card-text-type" not in s]
        c.update(type="Trainer", subtype={"Pokémon Tool": "Tool"}.get(sub, sub), card_text=" ".join(x for x in body if x) or None,
                 ability={"exists": False, "name": None, "effect": None})
    return c


def main():
    try:
        pd = {c["id"] for c in json.load(open(PD_FILE, encoding="utf8"))}
        cards = json.load(open("build/input.json", encoding="utf8")).get("allCards", [])
    except Exception as e:
        print(f"limitless cards: skipped ({e})")
        return
    cache = json.load(open(OUT, encoding="utf8")) if os.path.exists(OUT) else {}
    need = sorted({(s, int(n)) for s, n in cards if pd_id(s, n) not in pd})
    todo = [(s, n) for s, n in need
            if pd_id(s, n) not in cache or time.time() - cache[pd_id(s, n)].get("at", 0) > REREAD_DAYS * 86400][:MAX_NEW]
    ok = failed = 0
    for s, n in todo:
        cid = pd_id(s, n)
        try:
            req = urllib.request.Request(URL.format(set=s, num=n), headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                c = parse(r.read().decode("utf8"))
            cache[cid] = {**c, "at": time.time()}
            ok += 1
        except Exception as e:
            failed += 1
            print(f"limitless cards: {cid}: {e}")
        time.sleep(PAUSE)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(cache, open(OUT, "w", encoding="utf8"), ensure_ascii=False)
    print(f"limitless cards: {len(need)} cards not in PocketDecks; read {ok}, failed {failed}, in the file {len(cache)}")


if __name__ == "__main__":
    try:
        main()
    except Exception as e:   # never stop the build
        print(f"::warning title=Limitless cards::{e}")
