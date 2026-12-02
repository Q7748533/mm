import os, json, glob
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = os.path.join(ROOT, "public", "assets", "img")
OUT = os.path.join(ROOT, "data", "images.json")

SIZES = [1920, 1200, 800]

meta = {}
for path in sorted(glob.glob(os.path.join(IMG, "*.jpg"))):
    name = os.path.basename(path)
    im = Image.open(path).convert("RGB")
    w, h = im.size

    variants = []
    for target in SIZES:
        if target > w:
            continue
        nw = target
        nh = round(h * target / w)
        resized = im if target == w else im.resize((nw, nh), Image.LANCZOS)
        suffix = "" if target == w else f"-{target}"
        webp_name = name[:-4] + suffix + ".webp"
        resized.save(os.path.join(IMG, webp_name), "WEBP", quality=82, method=6)
        variants.append({
            "w": nw,
            "h": nh,
            "file": webp_name,
            "kb": round(os.path.getsize(os.path.join(IMG, webp_name)) / 1024)
        })

    meta[name] = {"w": w, "h": h, "variants": variants}
    sizes_str = ", ".join(f'{v["w"]}w={v["kb"]}kb' for v in variants)
    print(f"{name}: {w}x{h}  {sizes_str}")

json.dump(meta, open(OUT, "w", encoding="utf-8"), indent=2)
print("\nwritten", OUT)
