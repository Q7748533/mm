"""
从 MDD 异名表（Species_Syn_v2.5.csv，约 65 MB）提取本站物种的异名。

**重要限制**：这张表提取不出「有效亚种」。
MDD 只跟踪种级分类，所有亚种组合（如 Panthera tigris sondaica）在
`MDD_validity` 里都标为 `synonym`，无法与真正的同物异名区分。
有效亚种请用主表的 `subspecies` 字段，见 tools/fetch_mdd.py 的 parse_subspecies()。

本脚本的输出（data/mdd-syn.json）用途是「分类沿革」——查一个物种历史上
被归入过哪些属、用过哪些名字。适合写命名史，不适合做亚种清单。

用法：
  1. 把 Species_Syn_v2.5.csv 放进 data/
  2. python tools/fetch_synonyms.py
"""

import csv
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "data", "Species_Syn_v2.5.csv")
OUT = os.path.join(ROOT, "data", "mdd-syn.json")
SPECIES = os.path.join(ROOT, "data", "species.json")

if not os.path.exists(SRC):
    print("缺少 data/Species_Syn_v2.5.csv")
    sys.exit(1)

site = json.load(open(SPECIES, encoding="utf-8"))
ALIAS = {"snow-leopard": ["Panthera uncia", "Uncia uncia"]}

targets = {}
for s in site["species"]:
    for n in ALIAS.get(s["slug"], [s["scientific"]]):
        targets[n.lower()] = s["slug"]

result = {s["slug"]: {"subspecies": [], "synonyms": []} for s in site["species"]}

with open(SRC, encoding="utf-8-sig", newline="") as f:
    reader = csv.DictReader(f)
    for row in reader:
        species = (row.get("MDD_species") or "").strip().replace("_", " ")
        slug = targets.get(species.lower())
        if not slug:
            continue

        validity = (row.get("MDD_validity") or "").strip().lower()
        rank = (row.get("MDD_original_rank") or "").strip().lower()
        sub = (row.get("MDD_subspecificEpithet") or "").strip()
        author = (row.get("MDD_author") or "").strip()
        year = (row.get("MDD_year") or "").strip()
        combo = (row.get("MDD_original_combination") or "").strip()

        entry = {
            "name": (species + " " + sub).strip() if sub else species,
            "author": author,
            "year": year,
            "original": combo,
        }

        if sub and rank == "subspecies" and validity == "valid":
            result[slug]["subspecies"].append(entry)
        elif validity == "synonym" and not sub:
            result[slug]["synonyms"].append(entry)

for slug, data in result.items():
    data["subspecies"].sort(key=lambda x: x["name"])
    data["synonyms"].sort(key=lambda x: x["name"])

json.dump(result, open(OUT, "w", encoding="utf-8"), indent=2, ensure_ascii=False)

print(f"已写入 {OUT}\n")
for slug, data in result.items():
    subs = data["subspecies"]
    print(f"{slug}: {len(subs)} 个有效亚种，{len(data['synonyms'])} 条异名")
    for s in subs:
        print(f"    {s['name']}  {s['author']}, {s['year']}")
