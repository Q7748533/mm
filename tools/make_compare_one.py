"""
把生成的犀牛剪影和现有的人物剪影合成为尺寸对比图。

为什么这么做而不是直接让模型画「人 + 犀牛」：
相对大小是这张图唯一的论据。人物从已有对比图里取（那套图的尺度已经统一），
犀牛按 data 里的头体长 285 cm 换算像素宽度——缩放由数据决定，不是模型说了算。
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
IMG = ROOT / "public" / "assets" / "img"
GOLD = (193, 154, 75)
BODY_LENGTH_M = 2.85      # data/species.json facts: Head-body length 285 cm
HUMAN_HEIGHT_M = 1.75
# 模型画出的剪影偏长条（长/高约 2.2，真实约 1.8）。横向尺寸按实测体长锁定，
# 纵向单独校正到合理肩高——只拉高 12% 左右，形状上看不出来，但不会显得像头猪。
TARGET_HEIGHT_M = 1.45
GAP_PX = 70


def alpha_from_black(im, thresh=40):
    a = np.array(im.convert("RGB")).astype(np.int16)
    dist = np.linalg.norm(a, axis=2)
    alpha = np.clip((dist - thresh) * 8, 0, 255).astype(np.uint8)
    rgba = np.zeros((a.shape[0], a.shape[1], 4), dtype=np.uint8)
    rgba[..., 0], rgba[..., 1], rgba[..., 2] = GOLD
    rgba[..., 3] = alpha
    return Image.fromarray(rgba, "RGBA")


def tint(img):
    a = np.array(img)
    a[..., 0], a[..., 1], a[..., 2] = GOLD
    return Image.fromarray(a, "RGBA")


def crisp(img):
    """缩放后重新二值化边缘，避免半透明毛边。"""
    a = np.array(img)
    a[..., 3] = np.where(a[..., 3] > 120, 255, 0).astype(np.uint8)
    return Image.fromarray(a, "RGBA")


def human_from_reference():
    """从已有对比图里裁出人物。第一段连续不透明列就是人物。"""
    ref = Image.open(IMG / "cmp-tiger.png").convert("RGBA")
    a = np.array(ref)
    cols = (a[..., 3] > 100).any(axis=0)
    runs, start = [], None
    for x, on in enumerate(cols):
        if on and start is None:
            start = x
        elif not on and start is not None:
            runs.append((start, x - 1))
            start = None
    if start is not None:
        runs.append((start, len(cols) - 1))
    x0, x1 = runs[0]
    sub = ref.crop((x0, 0, x1 + 1, ref.height))
    bb = sub.split()[3].getbbox()
    return sub.crop(bb)


def body_width_px(img):
    """
    头体长是「吻端到尾根」，剪影的 bbox 还包含尾巴。
    尾巴是一段细长突起：逐列看垂直跨度，从左侧开始，
    跨度第一次超过最大值 25% 的位置就算尾根。
    """
    a = np.array(img)[..., 3] > 100
    extents = []
    for x in range(a.shape[1]):
        ys = np.where(a[:, x])[0]
        extents.append((ys.max() - ys.min() + 1) if len(ys) else 0)
    peak = max(extents)
    tail_base = 0
    for x, e in enumerate(extents):
        if e > peak * 0.25:
            tail_base = x
            break
    return a.shape[1] - tail_base, tail_base


def main(src, body_m=BODY_LENGTH_M, height_m=TARGET_HEIGHT_M, out_name='cmp-black-rhino.png'):
    sil = crisp(alpha_from_black(Image.open(src)))
    bb = sil.split()[3].getbbox()
    sil = sil.crop(bb)

    human = tint(human_from_reference())
    px_per_m = human.height / HUMAN_HEIGHT_M

    body_px, tail_base = body_width_px(sil)
    target = body_m * px_per_m
    scale = target / body_px
    new_w = round(sil.width * scale)
    new_h = round(sil.height * scale)
    sil = crisp(sil.resize((new_w, new_h), Image.LANCZOS))

    # 纵向校正（height_m 传 0 表示不校正，按剪影自身比例）
    if height_m:
        want_h = round(height_m * px_per_m)
        if abs(want_h - sil.height) > 4:
            sil = crisp(sil.resize((sil.width, want_h), Image.LANCZOS))

    W = human.width + GAP_PX + sil.width
    H = max(human.height, sil.height)
    canvas = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    canvas.paste(human, (0, H - human.height), human)
    canvas.paste(sil, (human.width + GAP_PX, H - sil.height), sil)

    out = IMG / out_name
    canvas.save(out, "PNG", optimize=True)

    print(f"人物 {human.width}x{human.height} → {px_per_m:.1f} px/m")
    print(f"犀牛剪影 {sil.width}x{sil.height}（尾根在第 {tail_base} 列，体长 {body_px}px → {target:.0f}px）")
    print(f"输出 {out.name}: {W}x{H}, {out.stat().st_size // 1024}kb")


if __name__ == "__main__":
    # 用法: make_compare_one.py <剪影图> [体长m] [目标高度m|0] [输出文件名]
    a = sys.argv
    main(
        a[1] if len(a) > 1 else r"C:\Users\cc\AppData\Local\Temp\rhino-sil.png",
        float(a[2]) if len(a) > 2 else BODY_LENGTH_M,
        float(a[3]) if len(a) > 3 else TARGET_HEIGHT_M,
        a[4] if len(a) > 4 else 'cmp-black-rhino.png',
    )
