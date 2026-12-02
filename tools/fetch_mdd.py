"""
把 MDD 官方 CSV 转成本站需要的精简 JSON。

用法：
  1. 从 Zenodo 下载核心物种表（约 8-9 MB）
     https://zenodo.org/records/17033774
     文件名形如 MDD_v2.x_XXXXspecies.csv
  2. 放到 data/mdd.csv
  3. python tools/fetch_mdd.py

输出 data/mdd.json，供 verify-mdd.js 比对。
"""

import csv
import glob
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "data", "mdd.json")
SPECIES = os.path.join(ROOT, "data", "species.json")

# 优先用官方原始文件名，其次 mdd.csv
candidates = sorted(glob.glob(os.path.join(ROOT, "data", "MDD_v*.csv")))
if not candidates:
    fallback = os.path.join(ROOT, "data", "mdd.csv")
    if os.path.exists(fallback):
        candidates = [fallback]

if not candidates:
    print("缺少 MDD 物种表")
    print("请从 https://zenodo.org/records/17033774 下载 MDD_v2.5_6904species.csv 放进 data/")
    sys.exit(1)

SRC = candidates[-1]
print(f"读取 {os.path.basename(SRC)}")

# 本站的物种 slug -> MDD 学名（处理异名情况）
ALIAS = {
    "snow-leopard": ["Panthera uncia", "Uncia uncia"],
}

# MDD 把台湾、香港、澳门作为独立条目，统一修正
REGION_FIX = {
    "Taiwan": "Taiwan, China",
    "Hong Kong": "Hong Kong, China",
    "Macao": "Macao, China",
    "Macau": "Macao, China",
}


def parse_subspecies(text):
    """主表的 subspecies 字段是文本，形如：
    _P. t. sondaica_ (Temminck, 1844) (synonyms: _balica_ (Schwarz, 1912), ...); _P. t. tigris_ ...
    取每段中 synonyms 之前的主名。"""
    out = []
    if not text or text.strip() == "NA":
        return out
    for chunk in text.split("; "):
        head = chunk.split("(synonyms:")[0].split("(fossil")[0].strip()
        m = re.match(r"_([^_]+)_\s*(?:\(([^)]*)\))?", head)
        if not m:
            continue
        name = m.group(1).strip()
        author = (m.group(2) or "").strip()
        fossil = "fossil" in chunk
        out.append({"name": name, "author": author, "fossil": fossil})
    return out


def split_countries(raw):
    """MDD 用 | 分隔国家，尾部带 ? 表示不确定。"""
    confirmed, uncertain = [], []
    for item in (raw or "").split("|"):
        item = item.strip()
        if not item:
            continue
        if item.endswith("?"):
            name = item[:-1].strip()
            uncertain.append(REGION_FIX.get(name, name))
        else:
            confirmed.append(REGION_FIX.get(item, item))
    return confirmed, uncertain

site = json.load(open(SPECIES, encoding="utf-8"))
targets = {}
for s in site["species"]:
    names = ALIAS.get(s["slug"], [s["scientific"]])
    for n in names:
        targets[n.lower()] = s["slug"]

rows = {}
version = None

with open(SRC, encoding="utf-8-sig", newline="") as f:
    reader = csv.DictReader(f)
    fields = {k.strip(): k for k in reader.fieldnames}
    need = ["sciName", "order", "family", "genus", "iucnStatus", "countryDistribution"]
    for col in need:
        if col not in fields:
            print(f"CSV 缺少字段 {col}，实际字段：{list(fields)[:12]}…")
            sys.exit(1)

    for row in reader:
        raw = (row[fields["sciName"]] or "").strip()
        sci = raw.replace("_", " ")
        slug = targets.get(sci.lower())
        if not slug:
            continue
        confirmed, uncertain = split_countries(row[fields["countryDistribution"]])
        sub_raw = (row[fields["subspecies"]] or "").strip() if "subspecies" in fields else ""
        rows[slug] = {
            "sciName": sci,
            "order": (row[fields["order"]] or "").strip(),
            "family": (row[fields["family"]] or "").strip(),
            "genus": (row[fields["genus"]] or "").strip(),
            "iucn": (row[fields["iucnStatus"]] or "").strip(),
            "subspecies": parse_subspecies(sub_raw),
            "countriesConfirmed": confirmed,
            "countriesUncertain": uncertain,
        }

m = re.search(r"v?(\d+\.\d+)", os.path.basename(SRC))
if m:
    version = m.group(1)

json.dump({"version": version, "source": "MDD CSV", "species": rows}, open(OUT, "w", encoding="utf-8"), indent=2, ensure_ascii=False)

print(f"MDD 版本 {version or '未知'}，匹配到 {len(rows)}/{len(site['species'])} 个物种")
for slug in targets.values():
    if slug not in rows:
        print(f"  未匹配：{slug}")
print(f"已写入 {OUT}")
