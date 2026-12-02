import json
from pathlib import Path
from PIL import Image
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "_gen"
DST = ROOT / "public" / "assets" / "img"

ITEMS = {
    "cmp-elephant": "cmp-elephant.png",
    "cmp-snow-leopard": "cmp-snow-leopard.png",
    "cmp-orca": "cmp-orca.png",
    "cmp-polar-bear": "cmp-polar-bear.png",
    "cmp-giant-panda": "cmp-giant-panda.png",
    "cmp-tiger": "cmp-tiger.png",
    "cmp-chimpanzee": "cmp-chimpanzee.png"
}

MAX_W = 1400
meta_path = ROOT / "data" / "compare.json"
meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}

for key, out_name in ITEMS.items():
    src = SRC / f"{key}.png"
    if not src.exists():
        print(f"skip {key}")
        continue

    im = Image.open(src).convert("RGB")
    arr = np.array(im).astype(np.int16)
    h, w, _ = arr.shape

    # 用四角估计背景色
    corners = np.array([
        arr[2, 2], arr[2, w - 3], arr[h - 3, 2], arr[h - 3, w - 3]
    ])
    bg = np.median(corners, axis=0)

    dist = np.linalg.norm(arr - bg, axis=2)
    alpha = np.clip((dist - 12) * 10, 0, 255).astype(np.uint8)

    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    rgba[..., 0] = 193
    rgba[..., 1] = 154
    rgba[..., 2] = 75
    rgba[..., 3] = alpha

    img = Image.fromarray(rgba, "RGBA")
    bbox = img.split()[3].getbbox()
    img = img.crop(bbox)

    if img.width > MAX_W:
        nh = round(img.height * MAX_W / img.width)
        img = img.resize((MAX_W, nh), Image.LANCZOS)
        a2 = np.array(img)[..., 3]
        a2 = np.where(a2 > 110, 255, 0).astype(np.uint8)
        arr2 = np.array(img)
        arr2[..., 3] = a2
        img = Image.fromarray(arr2, "RGBA")

    img.save(DST / out_name, "PNG", optimize=True)
    kb = round((DST / out_name).stat().st_size / 1024)
    meta[key] = {"w": img.width, "h": img.height, "kb": kb}
    print(f"{out_name}: {img.width}x{img.height} {kb}kb  bg={bg.astype(int).tolist()}")

(ROOT / "data" / "compare.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
print("written data/compare.json")