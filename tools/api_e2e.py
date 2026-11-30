"""End-to-end test of the API scraper (Nov 30, 2026; not part of the site build).
  prepare <data> <copy> <tid>...  copy data/ without these events (index, raw, decklists)
  compare <data> <copy> <tid>...  compare the re-fetched events with the stored ones"""
import json, os, shutil, sys

def load(p):
    return json.load(open(p, encoding="utf8"))

cmd, data, copy, tids = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
if cmd == "prepare":
    shutil.copytree(data, copy)
    idx = load(f"{copy}/index.json")
    for t in tids:
        info = idx["done"].pop(t)
        os.remove(f"{copy}/{info['path']}")
        if os.path.exists(f"{copy}/decklists/{t}.json"):
            os.remove(f"{copy}/decklists/{t}.json")
    json.dump(idx, open(f"{copy}/index.json", "w"), indent=1)
    print("removed", tids)
else:
    bad = 0
    for t in tids:
        a, b = load(f"{data}/index.json")["done"][t], load(f"{copy}/index.json")["done"].get(t)
        if not b:
            print(t, "NOT FETCHED"); bad += 1; continue
        r0, r1 = load(f"{data}/{a['path']}"), load(f"{copy}/{b['path']}")
        head = [k for k in r0 if k not in ("fetched_at", "entries", "rounds") and r0[k] != r1.get(k)]
        e0 = {e["pid"]: e for e in r0["entries"]}
        ent = sum(1 for e in r1["entries"] if e != e0.get(e["pid"])) + abs(len(r0["entries"]) - len(r1["entries"]))
        key = lambda r: sorted(json.dumps([rd["n"], rd["kind"], m["a"], m["b"], m["winner"], m["special"]]) for rd in r["rounds"] for m in rd["matches"])
        mt = key(r0) != key(r1)
        d0 = load(f"{data}/decklists/{t}.json") if os.path.exists(f"{data}/decklists/{t}.json") else {}
        d1 = load(f"{copy}/decklists/{t}.json") if os.path.exists(f"{copy}/decklists/{t}.json") else {}
        ld = sum(1 for p in set(d0) | set(d1) if d0.get(p) != d1.get(p))
        print(f"{t}: header diff {head}, entries diff {ent} of {len(r0['entries'])}, matches same {not mt} "
              f"({sum(len(rd['matches']) for rd in r0['rounds'])}), lists diff {ld} of {len(d0)}, api id {b.get('api', '-')}")
        bad += bool(head or mt or ld)
    print("RESULT:", "same" if not bad else f"{bad} events differ")
