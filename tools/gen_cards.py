"""
预生成社交分享卡片（1080x1350 JPEG），供 Pinterest 等需要公开图片 URL 的平台使用。

用法：python tools/gen_cards.py
输出：public/assets/share/<slug>.jpg（quality 88）
"""

import json
import os
import textwrap
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG_DIR = os.path.join(ROOT, "public", "assets", "img")
OUT_DIR = os.path.join(ROOT, "public", "assets", "share")
os.makedirs(OUT_DIR, exist_ok=True)

W, H, PAD = 1080, 1350, 72

SERIF = "C:/Windows/Fonts/georgia.ttf"
SERIF_IT = "C:/Windows/Fonts/georgiai.ttf"
SANS = "C:/Windows/Fonts/segoeui.ttf"
SANS_B = "C:/Windows/Fonts/seguisb.ttf"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


data = json.load(open(os.path.join(ROOT, "data", "species.json"), encoding="utf-8"))


# 每张图的取景位置。竖版卡片按高度铺满，横向会裁掉很多，
# 主体偏向一侧时必须给横向值，否则会把头切掉。
FOCUS = {
    "hero-black-rhino.jpg": (0.10, 0.42, 1.0),
    "hero-snow-leopard.jpg": (0.15, 0.45, 1.0),
    # 鸭嘴兽在画面下半部，竖版卡片不加缩放会整个落进底部渐变里
    "hero-platypus.jpg": (0.40, 1.0, 1.35),
}


def cover(img, w, h, fx=0.5, fy=0.42, zoom=1.0):
    s = max(w / img.width, h / img.height) * zoom
    nw, nh = int(img.width * s + 0.5), int(img.height * s + 0.5)
    img = img.resize((nw, nh), Image.LANCZOS)
    left = int((nw - w) * fx)
    top = int((nh - h) * fy)
    return img.crop((left, top, left + w, top + h))


def gradient_mask():
    """自上而下的黑色渐变遮罩：顶部有暗角，中部透出图片，底部接近纯黑。"""
    m = Image.new("L", (1, H))
    stops = [(0.0, 158), (0.16, 87), (0.38, 140), (0.62, 235), (1.0, 252)]
    for y in range(H):
        t = y / (H - 1)
        for i in range(len(stops) - 1):
            t0, v0 = stops[i]
            t1, v1 = stops[i + 1]
            if t0 <= t <= t1:
                k = (t - t0) / (t1 - t0) if t1 > t0 else 0
                m.putpixel((0, y), int(v0 + (v1 - v0) * k))
                break
    return m.resize((W, H))


MASK = gradient_mask()


def draw_card(sp):
    canvas = Image.new("RGB", (W, H), (10, 10, 11))

    hero = os.path.join(IMG_DIR, sp["hero"])
    if os.path.exists(hero):
        im = Image.open(hero).convert("RGB")
        f = FOCUS.get(sp["hero"], (0.5, 0.42, 1.0))
        fx, fy, zoom = (f + (1.0,))[:3]
        canvas.paste(cover(im, W, H, fx, fy, zoom), (0, 0))

    black = Image.new("RGB", (W, H), (10, 10, 11))
    canvas = Image.composite(black, canvas, MASK)

    d = ImageDraw.Draw(canvas)

    # 品牌
    d.text((PAD, 96), "WORLD MAMMALS", font=font(SANS_B, 22), fill=(217, 178, 106))

    # 物种名（自动换行）
    f_name = font(SERIF, 92)
    lines = []
    for line in textwrap.wrap(sp["name"], width=16):
        lines.append(line)
    y = 880 - (len(lines) - 1) * 98
    for line in lines:
        d.text((PAD, y), line, font=f_name, fill=(234, 230, 222))
        y += 98
    name_bottom = y - 98 + 92

    # 学名
    d.text((PAD, name_bottom + 24), sp["scientific"], font=font(SERIF_IT, 38), fill=(196, 191, 181))

    # IUCN 徽章
    label = f"{sp['iucn']} · {sp['iucnLabel']}"
    f_badge = font(SANS_B, 20)
    tw = d.textlength(label, font=f_badge)
    by = name_bottom + 68
    d.rectangle([PAD, by, PAD + tw + 40, by + 46], outline=(193, 154, 75), width=2)
    d.text((PAD + 20, by + 12), label, font=f_badge, fill=(193, 154, 75))

    # 底部数据
    line_y = H - 220
    d.line([(PAD, line_y), (W - PAD, line_y)], fill=(70, 68, 64), width=1)

    picks = []
    for want in ("Body mass", "Head-body length", "Lifespan", "Population"):
        for f in sp.get("facts", []):
            if f["label"] == want and len(picks) < 3:
                picks.append(f)

    col = (W - PAD * 2) / max(len(picks), 1)
    for i, f in enumerate(picks):
        x = PAD + col * i
        d.text((x, line_y + 34), f["label"].upper(), font=font(SANS_B, 17), fill=(139, 134, 125))
        d.text((x, line_y + 66), f["value"], font=font(SERIF, 32), fill=(234, 230, 222))

    d.text((PAD, H - 56), "worldmammals.com", font=font(SANS, 20), fill=(139, 134, 125))

    return canvas


for sp in data["species"]:
    card = draw_card(sp)
    out = os.path.join(OUT_DIR, sp["slug"] + ".jpg")
    card.save(out, "JPEG", quality=88, optimize=True, progressive=True)
    kb = round(os.path.getsize(out) / 1024)
    print(f"{sp['slug']}.jpg  {kb}kb")

print(f"\n已写入 {OUT_DIR}")
