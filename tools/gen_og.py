"""
生成 OG 分享卡（1200x630 JPEG）。

为什么单独出图：X / Facebook / LinkedIn 的卡片按 1.91:1 裁切。
直接复用文章头图会出问题——非洲象头图是 1:1，进卡片左右各切掉约四分之一；
雪豹是 1.6，也会切。自己裁到 1.905:1 才能控制构图。

用法：python tools/gen_og.py
输出：public/assets/og/<key>.jpg（quality 86）
"""

import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG_DIR = os.path.join(ROOT, "public", "assets", "img")
OUT_DIR = os.path.join(ROOT, "public", "assets", "og")
os.makedirs(OUT_DIR, exist_ok=True)

W, H, PAD = 1200, 630, 64

SERIF = "C:/Windows/Fonts/georgia.ttf"
SERIF_IT = "C:/Windows/Fonts/georgiai.ttf"
SANS = "C:/Windows/Fonts/segoeui.ttf"
SANS_B = "C:/Windows/Fonts/seguisb.ttf"

INK = (234, 230, 222)
DIM = (150, 145, 136)
GOLD = (217, 178, 106)
BG = (10, 10, 11)

# 每张图的垂直取景位置。0 = 顶部，1 = 底部。
# 象和黑猩猩是竖构图，主体偏上，取 0.30 / 0.34 保住头。
FOCUS = {
    "hero-elephant.jpg": 0.28,
    "hero-chimpanzee.jpg": 0.30,
    "hero-snow-leopard.jpg": 0.42,
    "hero-tiger.jpg": 0.44,
    "hero-polar-bear.jpg": 0.45,
    "hero-giant-panda.jpg": 0.44,
    "hero-orca.jpg": 0.46,
}


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def cover(img, w, h, focus=0.45):
    s = max(w / img.width, h / img.height)
    nw, nh = int(img.width * s + 0.5), int(img.height * s + 0.5)
    img = img.resize((nw, nh), Image.LANCZOS)
    left = (nw - w) // 2
    top = int((nh - h) * focus)
    return img.crop((left, top, left + w, top + h))


def scrim():
    """底部压暗 + 左侧压暗，保证文字可读。"""
    v = Image.new("L", (1, H))
    for y in range(H):
        t = y / (H - 1)
        # 上四成几乎透明，下三成接近全黑
        val = 0 if t < 0.34 else int(255 * ((t - 0.34) / 0.66) ** 1.45)
        v.putpixel((0, y), val)
    v = v.resize((W, H))

    hz = Image.new("L", (W, 1))
    for x in range(W):
        t = x / (W - 1)
        val = 0 if t > 0.62 else int(190 * ((0.62 - t) / 0.62) ** 1.3)
        hz.putpixel((x, 0), val)
    hz = hz.resize((W, H))

    from PIL import ImageChops

    return ImageChops.lighter(v, hz)


MASK = scrim()


def draw_og(key, photo, title, subtitle, badge=None):
    canvas = Image.new("RGB", (W, H), BG)

    if photo:
        p = os.path.join(IMG_DIR, photo)
        if os.path.exists(p):
            im = Image.open(p).convert("RGB")
            canvas.paste(cover(im, W, H, FOCUS.get(photo, 0.45)), (0, 0))

    canvas = Image.composite(Image.new("RGB", (W, H), BG), canvas, MASK)
    d = ImageDraw.Draw(canvas)

    d.text((PAD, 50), "WORLD MAMMALS", font=font(SANS_B, 19), fill=GOLD)

    # 自下而上排版，元素间距固定，不会互相压住
    size = 58 if len(title) <= 26 else 44
    sub_h = 30
    badge_h = 38
    gap = 16
    bottom = H - 54

    if badge:
        badge_top = bottom - badge_h
        sub_top = badge_top - gap - sub_h
        foot_top = None
    else:
        foot_top = bottom - 22
        sub_top = foot_top - gap - sub_h
        badge_top = None

    title_top = sub_top - gap - size

    # 标题上方一条细金线，纯色卡不至于太空
    d.line([(PAD, title_top - 26), (PAD + 64, title_top - 26)], fill=GOLD, width=2)

    d.text((PAD, title_top), title, font=font(SERIF, size), fill=INK)

    if subtitle:
        d.text((PAD, sub_top + 2), subtitle, font=font(SERIF_IT, 25), fill=DIM)

    if badge:
        f_b = font(SANS_B, 17)
        tw = d.textlength(badge, font=f_b)
        d.rectangle([PAD, badge_top, PAD + tw + 34, badge_top + badge_h], outline=GOLD, width=2)
        d.text((PAD + 17, badge_top + 9), badge, font=f_b, fill=GOLD)
    else:
        d.text((PAD, foot_top), "worldmammals.com", font=font(SANS, 18), fill=DIM)

    out = os.path.join(OUT_DIR, key + ".jpg")
    canvas.save(out, "JPEG", quality=86, optimize=True, progressive=True)
    print(f"{key}.jpg  {round(os.path.getsize(out) / 1024)}kb")


data = json.load(open(os.path.join(ROOT, "data", "species.json"), encoding="utf-8"))

# 物种页：一张一图，标题是物种名，副标题是学名，徽章是 IUCN 等级
for sp in data["species"]:
    draw_og(
        sp["slug"],
        sp["hero"],
        sp["name"],
        sp["scientific"],
        f"{sp['iucn']} · {sp['iucnLabel']}",
    )

# 站级页面：只有首页用照片，其余用纯色卡，避免四页共用同一张图
draw_og("home", "hero-orca.jpg", "A field guide to the mammals", "6,904 species, one account at a time")
draw_og("taxonomy", None, "Every account, by order", "The 27 living orders of Mammalia")
draw_og("about", None, "How these accounts are built", "Five sources. Every figure cited.")
draw_og("method", None, "How a number gets here", "Five sources, nine fields, four checks")
draw_og("privacy", None, "Privacy", "No cookies, no analytics, no tracking")

print(f"\n已写入 {OUT_DIR}")
