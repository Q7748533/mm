# World Mammals 项目总结

最后更新：2026-12-02 21:40

## 项目概况

英文哺乳动物百科站，域名 worldmammals.com。核心机制是**物种页吃长尾搜索**——单个物种页可覆盖 30–80 个查询，靠内容规模而非外链增长。差异化支点是分布地图与按真实比例的尺寸对比图。

当前规模：**8 个物种页 + 6 个功能页 = 14 页**（13 条可索引 URL），物种页平均 1,420 词。

## 页面清单

| 页面 | 内容 | 词数 |
|---|---|---|
| `index.html` | 全屏 hero、三个数字、物种卡片、27 目分类表 | — |
| `taxonomy.html` | 可过滤物种列表、完整 27 目 | — |
| `about.html` | 方法论、数据来源、纠错渠道 | ~600 |
| `privacy.html` | 无 cookie、无统计的声明 | ~300 |
| `404.html` | noindex，不输出 canonical | — |
| 雪豹 | 8 节 + 5 FAQ | 1,541 |
| 草原象 | 9 节 + 5 FAQ | 1,472 |
| 虎鲸 | 9 节 + 5 FAQ | 1,501 |
| 北极熊 | 8 节 + 5 FAQ | 1,412 |
| 大熊猫 | 8 节 + 4 FAQ | 1,359 |
| 虎 | 8 节 + 5 FAQ | 1,403 |
| 黑猩猩 | 8 节 + 4 FAQ | 1,361 |

物种页结构：Overview → Taxonomy → 亚种/命名史（新增）→ Identification → Behaviour → Reproduction → Conservation → 相似物种表 → 尺寸对比图 → 分布地图 → Questions → References。

## 技术架构

零依赖：Node 构建脚本 + JSON 数据驱动 + 纯静态 HTML/CSS/JS。

```
data/species.json       全部内容（site 配置、27 目、7 物种）
data/iucn.json          IUCN 保护等级与分布快照
data/sources.json       数据源白名单（五源 + 九个允许字段）
data/mdd.json           MDD 分类与亚种（由 CSV 生成）
data/mdd-syn.json       MDD 异名（分类沿革用）
data/pantheria.txt      PanTHERIA 生活史数据库（2.3MB）
data/images.json        图片尺寸
data/compare.json       体型对比图尺寸
data/images-credit.json 图片来源与授权
build.js                渲染
validate.js             数据层闸门
seo.js                  产物层 SEO 闸门
content.js              内容层闸门（摘要/可移植句/FAQ/正文数字/叙述）
faq.js                  FAQ 三层生成器
tools/                  图片处理、数据核验、闸门自测
dist/                   产物，直传静态托管即可
```

## 五套闸门

构建顺序：**数据校验 → 渲染到内存 → SEO 校验 → 全部通过才写盘**。被拦时 `dist/` 一个字节都不变。

| 闸门 | 检查项 | 自测 |
|---|---|---|
| 数据层 `validate.js` + 内容层 `content.js` | 必填字段、slug 唯一、**facts 字段白名单**、图片存在、坐标范围、词数、占位符、摘要一致性、可移植句、FAQ 与正文数字溯源 | 14 项（`test-gate`） |
| SEO 层 `seo.js` | title/description 唯一与长度、H1 唯一、canonical、og:image 及文件存在、img 的 alt 与尺寸、内链、资源存在、sitemap 双向、JSON-LD、twitter 三件套、内联布局属性 | 18 项（`test-seo`） |
| 叙述层 | 主观词、情绪副词、陈词滥调、第一人称、模糊时间、空泛归因、夸张副词 | 8 项（`test-editorial`） |
| IUCN 快照 | 等级、评估年份、分布国家逐条比对 | 6 项（`test-iucn`） |
| 外部核验 | PanTHERIA 30 项、IUCN 8 物种、MDD 8 物种、Crossref DOI | — |

**共 46 项自测，全部通过。**

## 数据源规范

五个源，写死在 `data/sources.json`：

| 源 | 负责 | 授权 |
|---|---|---|
| Mammal Diversity Database v2.5 | 分类、物种数（6,904）、亚种、异名 | CC BY 4.0 |
| IUCN Red List | 保护等级、分布国家、成熟个体数、趋势、海拔 | IUCN 条款 |
| PanTHERIA | 体重、体长、妊娠、产仔、首次生育、家域、寿命 | 开放获取 |
| Natural Earth | 地图底图（仅海岸线，无国界） | Public domain |
| Crossref | DOI 验证 | 免费 API |

**facts 只能用九个字段**：Body mass / Head-body length / Gestation / Litter size / Age at first birth / Home range / Lifespan / Elevation / Population。闸门强制执行。

## 图片授权

| 类型 | 数量 | 授权 | 状态 |
|---|---|---|---|
| Pexels 照片 | 8 | Pexels License | ✅ 明确允许商用 |
| AI 生成体型图 | 7 | 本站生成 | ⚠️ 第三方 API 条款未确认 |
| Natural Earth 底图 | 1 | Public domain | ✅ 无限制 |

完整清单见 `data/images-credit.json`。

## 关键教训

### 1. 引用造假比数据错误更严重

五个物种的 facts 最初都存在 `src` 标注不实：数据来自搜索结果或记忆，却标成从未查阅的专著。IUCN 网页只有保护等级和分布，根本没有体重、妊娠期、寿命——但六条体型数据全标着 IUCN。

**修复**：全部改用 PanTHERIA 和 IUCN 可直接核验的字段。`src` 只能指向真正查过的文献。

### 2. 数据源声明必须与实际一致

首页曾写「distribution from GBIF」，但页面上的分布来自 IUCN 国家列表，GBIF 只在后台核验用过。PanTHERIA 和 Natural Earth 完全没提。

**原则**：没有展示的数据源不写进声明。

### 3. 填满表格的冲动会压过准确性

为了把 facts 凑到 7 条，宁可拼二手数字，也不愿承认「这个字段没有可靠来源」。肩高就是编的——PanTHERIA 根本没有这个字段。

**原则**：数据源没有的，不写。黑猩猩没有全球种群数，因为 IUCN 明确不给；空白比一个旧估计更诚实。

### 4. 校验器自己也会错

`numbers()` 四次出问题：删小数点（3.2→32）、只改一边的千分位、尾部逗号没清理、MDD 学名用下划线。

**教训**：规范化必须两边一致。校验器的 bug 比被校验的内容更难发现，因为它的输出看起来总是「有道理」。

### 5. 闸门的天花板

叙述层能防「AI 味」和空话，防不住「说得漂亮但是错的」。一个逻辑不成立的因果推理，所有规则都拦不住。

**闸门负责让人不偷懒，不负责让人不出错。**

### 6. 「先上线看数据」可能是回避决策

用户质疑「为什么不现在把密度做好再上线」，这个质疑是对的。内容密度不需要搜索数据就能评估——对比竞品的结构就知道缺什么。把判断推给未来，本质是偷懒。

**结果**：补强后平均词数从 1000–1200 提升到 1436，补的是亚种、命名史、生态型、保护区这些只有该物种才有的信息。

## 已知局限

| 项 | 状态 |
|---|---|
| 雪豹 1 条文献无链接 | Cat News 特刊无 DOI，官网 PDF 已 404 |
| 图片多为保护区/动物园环境 | Pexels 野生素材有限 |
| AI 生成图的 API 条款 | 第三方代理，无法完全确认 |
| 正文定性描述无闸门 | 只能靠写作纪律 |
| 作者是团队名 | 无具名个人，E-E-A-T 仍偏弱 |
| 无 GSC / 分析 | 上线后才能接 |
| 未部署 | `dist/` 可直传 Cloudflare Pages |
| 3 处分布国家分歧 | IUCN 与 MDD 不一致，已记录未修改 |

## 下一步

1. **上线**。继续本地打磨的边际收益已经很低，只有真实流量能验证这套模板。
2. 接 Google Search Console，观察 8 个物种页的索引与长尾排名。
3. 根据数据决定是否铺量——如果单页承接不了长尾查询，问题在内容结构而非数量。
4. 补具名作者，这是 E-E-A-T 唯一还空着的地方。
5. 商业化程度提高前，重做 AI 生成图（官方 API 或插画师）。
