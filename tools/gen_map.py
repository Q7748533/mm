import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "ne_110m_land.geojson")
OUT = os.path.join(ROOT, "data", "worldmap.path")

W, H = 720, 360

def proj(lon, lat):
    return round((lon + 180) * W / 360, 1), round((90 - lat) * H / 180, 1)

geo = json.load(open(SRC, encoding="utf-8"))
parts = []
total_pts = 0

for feat in geo["features"]:
    g = feat.get("geometry")
    if not g:
        continue
    if g["type"] == "Polygon":
        polys = [g["coordinates"]]
    elif g["type"] == "MultiPolygon":
        polys = g["coordinates"]
    else:
        continue
    for poly in polys:
        for ring in poly:
            if len(ring) < 4:
                continue
            xs = [p[0] for p in ring]
            ys = [p[1] for p in ring]
            if (max(xs) - min(xs)) * (max(ys) - min(ys)) < 2.0:
                continue
            cmds = []
            for i, (lon, lat) in enumerate(ring):
                x, y = proj(lon, lat)
                cmds.append(("M" if i == 0 else "L") + str(x) + " " + str(y))
            parts.append("".join(cmds) + "Z")
            total_pts += len(ring)

d = "".join(parts)
open(OUT, "w", encoding="utf-8").write(d)

svg = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 312" '
    'preserveAspectRatio="xMidYMid meet">'
    '<path d="' + d + '" fill="#212127" fill-rule="evenodd"/></svg>'
)
svg_path = os.path.join(ROOT, "public", "assets", "img", "world-land.svg")
open(svg_path, "w", encoding="utf-8").write(svg)
print("polygons:", len(parts), "points:", total_pts, "path bytes:", len(d), "svg bytes:", len(svg))
