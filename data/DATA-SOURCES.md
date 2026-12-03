# 数据核验记录

核验日期：2026-12-02

## 数据源白名单

见 `data/sources.json`。所有数据必须来自以下五个源，facts 只能使用九个标准字段：

```
Body mass / Head-body length / Gestation / Litter size /
Age at first birth / Home range / Lifespan / Elevation / Population
```

构建时 `validate.js` 会拒绝任何不在白名单内的字段名。

## 全站 facts 修复完成（2026-12-02）

**审计发现**：五个物种的 facts 最初全部存在 `src` 标注不实的问题。典型例子：

- 雪豹 8 条体型数据标着 McCarthy & Mallon 2016 专著 —— 该书从未查阅
- 大象 6 条数据标着 IUCN 评估 —— 但 IUCN 网页只有保护等级和分布，没有体重、妊娠期、寿命
- 虎鲸 7 条数据标着 Ford 2019 百科全书章节 —— 同样未查阅

**修复后**：五个物种的 facts 全部改为 PanTHERIA 或 IUCN 可直接核验的字段。

`npm run verify-data` 结果：**可量化字段 18 项，区间覆盖 18 项，硬性不一致 0，软提示 0。**

## 方法

1. **IUCN Red List 官方物种页** — 直接读取评估等级、评估年份、成熟个体数
2. **Crossref API** — 用 DOI 反查论文标题、年份、期刊，确认引用真实存在
3. **Wikipedia 对应条目** — 交叉比对体型、寿命、分类沿革等基础数据

## 已修正的错误（共 10 处）

| # | 物种 | 字段 | 原值 | 修正为 | 依据 |
|---|---|---|---|---|---|
| 1 | 雪豹 | 野外寿命 | 10–12 年 | 15–18 年 | Wikipedia（原值明显偏低） |
| 2 | 雪豹 | 体重 | 22–55 kg | 25–55 kg | Wikipedia：雌性可低于 25，雄性可达 75 |
| 3 | 雪豹 | 妊娠期 | 90–103 天 | 90–100 天 | Wikipedia |
| 4 | 雪豹 | 亚种 | 「已确认 3 个亚种」 | 「2017 年提出，但未被普遍采纳，多视为单型种」 | Wikipedia |
| 5 | 雪豹 | 冬季背毛长度 | 约 5 cm | 5–12 cm | Wikipedia |
| 6 | 大象 | 体重 | 4,000–6,300 kg | 3,000–6,000 kg | Wikipedia：雄均 6.0 t，雌均 3.0 t |
| 7 | 大象 | 分布国家 | 37 国 | 22 国 | IUCN 2021 评估的 extant 国家清单 |
| 8 | 大象 | 森林象拆分 | 「2001 年 Science 论文首次拆分」 | 「2000 年 Grubb 等提出，2001 年 Roca 等提供分子证据」 | Wikipedia 参考文献 |
| 9 | 虎鲸 | 新种学名 | *Orcinus rectipinna* | *Orcinus rectipinnus* | Morin et al. 2024 原文 |
| 10 | 虎鲸 | PCB 崩溃时间 | within a century | within decades | Desforges et al. 2018 结论 |

另外删除了一条无法确认的引用（Pitman 2019 的标题表述不确定）。

## 已核验无误的关键数据

| 数据点 | 值 | 来源 |
|---|---|---|
| 雪豹 IUCN 等级 | Vulnerable C1，2016-11-08 评估，2017 发布 | IUCN 官方页 |
| 雪豹成熟个体 | **2,710–3,386** | IUCN 官方页（原文数字，未改） |
| 雪豹世代长度 | 7.54 年 | IUCN 官方页 |
| 雪豹海拔上限 | 5,800 m | IUCN 官方页（文中写 5,500 m 为观测记录，保守） |
| 大象 IUCN 等级 | Endangered A2bd，2020-11-13 评估，2022 发布修订版 | IUCN 官方页 |
| 大象世代长度 | 25 年 | IUCN 官方页 |
| 虎鲸 IUCN 等级 | Data Deficient，2017-06-20 评估 | IUCN 官方页 |
| 2016 全球大象普查下降 | 30%（2007–2014） | EIA / National Geographic |

## MDD 分类核验结果（2026-12-02）

数据源：MDD v2.5 官方 CSV（`MDD_v2.5_6904species.csv`，9.3 MB，6,904 种）。

**分类字段：7/7 全部一致，0 错误。**

| 物种 | 目 | 科 | 属 | MDD 学名 |
|---|---|---|---|---|
| 雪豹 | Carnivora | Felidae | Panthera | Panthera uncia |
| 草原象 | Proboscidea | Elephantidae | Loxodonta | Loxodonta africana |
| 虎鲸 | Artiodactyla | Delphinidae | Orcinus | Orcinus orca |
| 北极熊 | Carnivora | Ursidae | Ursus | Ursus maritimus |
| 大熊猫 | Carnivora | Ursidae | Ailuropoda | Ailuropoda melanoleuca |
| 虎 | Carnivora | Felidae | Panthera | Panthera tigris |
| 黑猩猩 | Primates | Hominidae | Pan | Pan troglodytes |

**雪豹确认**：MDD v2.5 用 `Panthera uncia`，`Uncia` 降为亚属（`genus: Panthera, subgenus: Uncia`）。与 2017 年分类修订一致。

### 分布国家分歧（3 处，均已核对 IUCN 评估原文）

| 物种 | 页面（IUCN） | MDD | 差异与原因 |
|---|---|---|---|
| 草原象 | 23 国 | 34 国 | 页面 = IUCN 的 **Extant (resident) 22 国** + **Extant & Reintroduced 1 国**（Eswatini）。MDD 多出 11 国：Benin、Burkina Faso、Côte d'Ivoire、Ghana、Guinea、Guinea-Bissau、Liberia、Niger、Senegal、Sierra Leone、Togo。Burkina Faso 在 IUCN 只列 **Extant (passage)**，其余西非国家根本未列为 resident |
| 虎 | 10 国 | 11 国 | MDD 多 Laos。IUCN 评估把老挝列在 **Extinct** 名单里，不是「未列」也不是「疑似」——两者对同一事实的判断不同 |
| 黑猩猩 | 21 国 | 20 国 | 页面多 Angola。IUCN 评估把安哥拉列为 **Extant (resident)**；MDD 完全没有这个国家。另外 Benin、Burkina Faso、Togo 在 IUCN 属 **Possibly Extinct**，页面已在分布说明里写明 |

**处理原则**：以 IUCN 为主源（保护状态与分布的权威），页面跟 IUCN，三处均在物种页的分布说明里写明，不静默取舍。

**口径（已统一）**：页面一律按「resident + 重引入」计数，passage 不计。

- 草原象 23 = 22 resident + Eswatini（重引入）；Burkina Faso 仅 passage，不计
- 黑犀牛 12 = 7 resident + 5 重引入

两页的分布说明都写明了这条规则。

**校验**：`verify-mdd.js` 里 `KNOWN` 表登记了这三处，命中只提示不报警；出现新的国家差异仍会报警（已用注入假国家的方式验证）。

### 亚种数据（已结构化）

从主表 `subspecies` 字段解析，`data/mdd.json` 的 `subspecies` 数组：

| 物种 | 有效亚种 |
|---|---|
| 黑猩猩 | 4 个：*P. t. ellioti* (Matschie, 1914)、*P. t. schweinfurthii* (Giglioli, 1872)、*P. t. troglodytes* (Blumenbach, 1775)、*P. t. verus* |
| 虎 | 2 个现存：*P. t. sondaica* (Temminck, 1844)、*P. t. tigris* (Linnaeus, 1758)；另有 2 个化石亚种 |
| 大熊猫 | 2 个现存：*A. m. melanoleuca* (David, 1869)、*A. m. qinlingensis*；另有 1 个化石亚种 |
| 雪豹 / 草原象 / 北极熊 / 虎鲸 | MDD 视为单型种，无亚种 |

**雪豹特别注意**：MDD v2.5 将雪豹列为单型种（无亚种），与 2017 年提出的三亚种假说形成对照。页面正文已说明「提出但未被普遍采纳」，与 MDD 的处理一致。

### 异名表的限制

`Species_Syn_v2.5.csv`（65 MB）**无法提取有效亚种**——MDD 只跟踪种级分类，所有亚种组合的 `MDD_validity` 都标为 `synonym`，与真正的同物异名无法区分。

它的正确用途是「分类沿革」：查一个物种历史上被归入过哪些属。例如雪豹的异名链是 *Felis uncia* (1775) → *Uncia uncia* → *Panthera uncia*，这条线索可以支撑命名史叙述。

## 数据源声明修正（2026-12-02）
**物种数错误**：站点原本写「6,600 species」，是过时数据。Mammal Diversity Database v2.5（2023）现记录 **6,904 种**，其中现生野生 6,774 种、近期灭绝 113 种。

**声明与实际不符**：首页原写「taxonomy from ASM MDD, conservation status from IUCN, distribution from GBIF」。实际上：

- 分布数据来自 IUCN Red List 的国家列表，不是 GBIF
- GBIF 只在后台做过交叉核验，页面从未展示
- PanTHERIA（facts 的来源）和 Natural Earth（地图底图）完全没有提及

**修正后的四源声明**（首页、About 页、页脚统一）：

| 来源 | 负责 | 授权 |
|---|---|---|
| Mammal Diversity Database v2.5 | 分类、物种数、目级划分 | CC BY 4.0 |
| IUCN Red List | 保护等级、国家分布、成熟个体数 | IUCN 使用条款 |
| PanTHERIA (Jones et al. 2009) | 体重、体长、妊娠期、产仔数、家域、寿命 | 开放获取 |
| Natural Earth | 分布图底图（仅海岸线，无国界） | Public domain |

GBIF 已从声明中移除——**没有展示的数据源不该出现在声明里**。

## facts 来源修复记录（2026-12-02）

**问题**：北极熊和大熊猫的 facts 最初包含「肩高 1.6 m」「体长 2.4–2.6 m」「体重 350–700 kg」等数据，`src` 标注为物种专著。但这些数字实际来自搜索结果的二手来源（含中文百科），**标注的文献并未查阅**——属于引用造假。

**审计发现的差距**：

| 字段 | 原写法 | PanTHERIA 实测 | 结论 |
|---|---|---|---|
| 北极熊头体长 | 2.4–2.6 m | 1.99 m（均值） | 均值落在所写范围之外 |
| 北极熊体重 | 350–700 kg | 372 kg（均值） | 上限无依据 |
| 北极熊妊娠期 | 8 个月 | 64.66 天 | 延迟着床，两者语义不同 |
| 肩高（两物种） | 1.6 m / 60–80 cm | **PanTHERIA 无此字段** | 无来源，已删除 |
| 大熊猫体重 | 70–125 kg | 118 kg（均值） | 合理 |

**修复**：两个物种的 facts 全部改为 PanTHERIA 提供的字段，`src` 指向新增的 PanTHERIA 文献（DOI 10.1890/08-1494.1）。正文和 FAQ 中与之矛盾的数字同步改写。

现在两个物种的 facts 包括：体重、头体长、妊娠期、产仔数、首次生育年龄、家域面积、寿命、种群数量——全部可在 PanTHERIA 或 IUCN 中查到。

**未解决**：正文中仍有若干具体数字（如「600 公里游泳」「17% 消化率」「99% 食物是竹子」）来自二手来源，未逐项核验。这些属于叙述性细节，不影响 facts 的准确性，但严格来说仍需溯源。

## 参考文献链接状态

除一条外，所有参考文献都带可点击链接：

| 文献 | 链接 |
|---|---|
| McCarthy & Mallon 2016《Snow Leopards》 | ScienceDirect（ISBN 978-0-12-802213-9） |
| GSLEP 2013 Bishkek Declaration | globalsnowleopard.org 官方页面 |
| 各 IUCN 评估 | iucnredlist.org 物种页 |
| 期刊论文 | DOI 链接，经 Crossref 反查确认 |

**唯一无链接的一条**：Kitchener et al. 2017, *A revised taxonomy of the Felidae*, Cat News Special Issue 11。

原因：该特刊没有 DOI；IUCN/SSC Cat Specialist Group 官网的 PDF 链接已失效（`catsg.org` 返回 404）；Murdoch Research Repository 有收录但未找到稳定直链。引用中保留了期刊名、期号和页码，读者可通过期刊名检索到。

## 6 个 DOI 全部通过 Crossref 验证
| DOI | 论文 |
|---|---|
| 10.1093/jhered/esx044 | Range-Wide Snow Leopard Phylogeography Supports Three Subspecies (2017) |
| 10.1126/science.1059936 | Genetic Evidence for Two Species of Elephant in Africa (2001) |
| 10.7717/peerj.2354 | Continent-wide survey reveals massive decline in African savannah elephants (2016) |
| 10.1371/journal.pone.0171903 | Inactivity/sleep in two wild free-roaming African elephant matriarchs (2017) |
| 10.1126/science.aat1953 | Predicting global killer whale population collapse from PCB pollution (2018) |
| 10.1098/rsos.231368 | Revised taxonomy of eastern North Pacific killer whales (2024) |

## IUCN 保护等级与分布核验

快照文件：`data/iucn.json`，2026-12-02 抓取。

| 物种 | 等级 | criteria | 评估日期 | 发布年 | 成熟个体 | 分布国家 |
|---|---|---|---|---|---|---|
| 雪豹 | VU | C1 | 2016-11-08 | 2017 | 2,710–3,386 | 12 国，与页面**完全一致** |
| 草原象 | EN | A2bd | 2020-11-13 | 2022 | 未提供 | 22 国，与页面**完全一致** |
| 虎鲸 | DD | — | 2017-06-20 | 2017 | 未提供 | 页面用海洋区域，跳过比对 |
| 北极熊 | VU | A3c | 2015-08-27 | 2015 | 未提供 | 6 国，与页面**完全一致** |
| 大熊猫 | VU | C2a(i); D1 | 2016-04-11 | 2016 | 500–1,000 | 页面按省份，跳过比对 |

**注意**：草原象 IUCN 页面标注的发布年是 2022（2021 评估的修订版），页面显示为 2021。这是「首次列入 EN 的年份」与「最新发布年份」的差别，脚本容忍 ±1 年。

**为什么是快照不是 API**：IUCN API v4 需要 token，且 iucnredlist.org 有 Cloudflare 防护，Node fetch 与 PowerShell 直接请求均返回 403。快照由官方页面抓取而来，字段与官方一致，但会过期。

---

## PanTHERIA 机器比对结果

数据源：Jones, K. E. et al. (2009). PanTHERIA: a species-level database of life history, ecology, and geography of extant and recently extinct mammals. *Ecology* 90: 2648. 文件 `data/pantheria.txt`。

比对方式：页面写的区间是否覆盖数据库实测值（容差 5%）。

| 物种 | 字段 | 页面 | 数据库 | 结果 |
|---|---|---|---|---|
| 雪豹 | 头体长 | 75–150 cm | 1146 mm | ✓ |
| 雪豹 | 体重 | 25–55 kg | 32.5 kg | ✓ |
| 雪豹 | 寿命 | 15–18 yrs | 216 月（18 年） | ✓ |
| 大象 | 体重 | 3,000–6,000 kg | 3,825 kg | ✓ |
| 大象 | 妊娠期 | 22 months | 660 天 | ✓ |
| 大象 | 寿命 | 60–70 yrs | 960 月（80 年） | ⚠ 语义差异 |
| 虎鲸 | 体长 | 5.5–7.7 m 雌 / 至 9.8 m 雄 | 8,653 mm | ✓（修正后） |
| 虎鲸 | 体重 | 至 5,600 kg | 5,629 kg | ✓ |
| 虎鲸 | 寿命 | 50–60 yrs 雄 | 1,200 月（100 年） | ⚠ 语义差异 |
| 虎鲸 | 雌性寿命 | 80–90 yrs | 1,200 月（100 年） | ⚠ 语义差异 |

**本轮比对抓到的真实错误**：虎鲸体长原写「6–8 m 雄 / 5–7 m 雌」，PanTHERIA 为 8,653 mm，超出区间 33%。经 WWF 与 Georgia Strait 恢复策略文件核实，虎鲸实际为 5.5–9.8 m，已修正；体重上限也从 6,000 kg 下调为 5,600 kg。

**3 条 ⚠ 的说明**：PanTHERIA 记录的是「最大寿命」（含圈养记录），页面写的是「野外典型寿命」，两者语义不同，不是错误。

---

## facts 数据来源映射

侧栏每个数字都带 `src`，指向参考文献索引，页面上渲染成可点击的上标。

| 物种 | 数据项 | src | 指向 |
|---|---|---|---|
| 雪豹 | 头体长 / 尾长 / 体重 / 肩高 / 寿命 | 2 | McCarthy & Mallon 2016（专著，含形态与生活史章节） |
| 雪豹 | 海拔 / 种群 | 3 | IUCN 2017 评估 |
| 大象 | 肩高 / 体重 / 妊娠期 / 寿命 / 食量 / 饮水 | 3 | Gobush et al. 2021 IUCN 评估 |
| 大象 | 种群 | 2 | Thouless et al. 2016 非洲象状况报告 |
| 虎鲸 | 体长 / 体重 / 背鳍 / 寿命 | 2 | Ford 2019（海洋哺乳动物百科词条） |
| 虎鲸 | 分布 / 种群 | 3 | Reeves et al. 2017 IUCN 评估 |

**注意**：`src` 指向的是「包含该数据的最相关文献」，多数为专著或评估报告中的综合数据，未逐项追溯到原始测量研究。这比不标来源好，但还不是一级证据。要做到一级证据，需要为每个数字单独引用原始论文。

## 仍然存在不确定性的表述

以下内容未逐条追溯原始文献，属于综述性表述，扩量前建议复核：

- 雪豹捕猎成功率「well below one in five attempts」— 来自文献的一般性描述，未定位到具体研究
- 大象鼻部「约 40,000 个肌肉单元」— 常见科普数字，原始出处不明
- 虎鲸南方居留群「约 75 头」— 数量逐年变动，需按最新普查更新
- 各国种群数字（雪豹：中国 4,500、蒙古 1,000 等）— 未逐国核对官方来源

## 维护约定

新增物种时，每个数字应能对应到 `references` 里的某一条。做不到就不要写具体数字，改写成区间或定性描述。
