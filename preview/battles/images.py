# Card images of battles.json that the site does not have (cards in no stored tournament list): PocketDecks image -> <public>/c/<id>.webp,
# 240 px as pipeline/images.py. Kept in cache/battles-c/ (the image cache). Exit 1 when one is missing.
import io, json, os, re, shutil, sys, urllib.request
from PIL import Image
pub, keep = sys.argv[1], "cache/battles-c"
os.makedirs(keep, exist_ok=True); os.makedirs(f"{pub}/c", exist_ok=True)
ids = sorted(set(re.findall(r'"([a-z]{1,2}\d?[a-z]?-\d{3})"', open("preview/battles/battles.json", encoding="utf8").read())))
bad = made = 0
for cid in ids:
    out, k = f"{pub}/c/{cid}.webp", f"{keep}/{cid}.webp"
    if os.path.exists(out): continue
    try:
        if not os.path.exists(k):
            s, n = cid.split("-")
            b = urllib.request.urlopen(f"https://raw.githubusercontent.com/PocketDecks/pokemon-tcg-pocket-cards/refs/heads/main/images/webp/cards/{s}/{n}.webp", timeout=30).read()
            im = Image.open(io.BytesIO(b)).convert("RGBA")
            im.resize((240, round(im.height * 240 / im.width)), Image.LANCZOS).save(k, "WEBP", quality=80, method=6)
        shutil.copy(k, out); made += 1
    except Exception as e:
        bad += 1; print(f"  {cid}: {e}")
print(f"battles preview images: {len(ids)} cards, {made} added, {bad} missing")
sys.exit(1 if bad else 0)
