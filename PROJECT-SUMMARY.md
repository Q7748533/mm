# World Mammals 项目总结

最后更新：2026-12-03 13:26

## 项目概况

英文哺乳动物百科站，域名 worldmammals.com。核心机制是**物种页吃长尾搜索**——单个物种页可覆盖 30–80 个查询，靠内容规模而非外链增长。差异化支点是分布地图与按真实比例的尺寸对比图。

当前规模：**9 个物种页 + 6 个功能页 = 15 页**（14 条可索引 URL），物种页平均 1,412 词。

这行数字由 `npm run build` 结束时打印，改文档时直接抄，不要手数。

## 页面清单

| 页面 | 内容 | 词数 |
|---|---|---|
| `index.html` | 全屏 hero、三个数字、物种卡片、27 目分类表 | — |
| `taxonomy.html` | 可过滤物种列表、完整 27 目 | — |
| `about.html` | 方法论摘要、数据来源、纠错渠道 | ~600 |
| `method.html` | 五源、九字段、五道关、源冲突处理、发布前检查 | 1,062 |
| `privacy.html` | 无 cookie、无统计的声明 | ~300 |
| `404.html` | noindex，不输出 canonical | — |
| 雪豹 | 8 节 + 5 FAQ | 1,541 |
| 草原象 | 9 节 + 5 FAQ | 1,472 |
| 虎鲸 | 9 节 + 5 FAQ | 1,501 |
| 北极熊 | 8 节 + 5 FAQ | 1,412 |
| 大熊猫 | 8 节 + 4 FAQ | 1,359 |
| 虎 | 8 节 + 5 FAQ | 1,403 |
| 黑猩猩 | 8 节 + 4 FAQ | 1,361 |
| 黑犀牛 | 9 节 + 5 FAQ | 1,315 |
| 鸭嘴兽 | 8 节 + 4 FAQ | 1,341 |

物种页结构：Overview → Taxonomy →〔物种专属节〕→ Identification → Behaviour →〔食性/狩猎等〕→ Reproduction →〔栖息地〕→ Conservation → 相似物种表 → 尺寸对比图 → 分布地图 → Questions → References。

括号里按物种调整：雪豹是近缘种，虎鲸是生态型与发声，黑犀牛是命名与栖息地。固定骨架只保证「是什么 / 长什么样 / 怎么活 / 还剩多少」这四问不缺。

## 技术架构

零依赖：Node 构建脚本 + JSON 数据驱动 + 纯静态 HTML/CSS/JS。

```
data/species.json       全部内容（site 配置、27 目、8 物种）
data/iucn.json          IUCN 保护等级与分布快照
data/sources.json       数据源白名单（五源 + 九个允许字段）
data/mdd.json           MDD 分类与亚种（由 CSV 生成）
data/mdd-syn.json       MDD 异名（分类沿革用）
data/pantheria.txt      PanTHERIA 生活史数据库（2.3MB）
data/images.json        图片尺寸
data/compare.json       体型对比图尺寸（历史记录，构建已改为读 PNG 头）
data/images-credit.json 图片来源与授权
build.js                渲染
validate.js             数据层闸门
seo.js                  产物层 SEO 闸门
content.js              内容层闸门（摘要/可移植句/FAQ/正文数字/叙述）
faq.js                  FAQ 三层生成器
public/assets/og/       1200×630 分享卡（预生成，npm run og）
public/assets/share/    1080×1350 Pinterest 卡（预生成，npm run cards）
public/assets/img/      头图与 webp 变体、体型对比图、地图底图
tools/                  图片处理、数据核验、闸门自测、移动端检查
dist/                   产物，推送到 GitHub 后由 Cloudflare Pages 构建
```

## AI 可读（GEO）

| 产物 | 内容 |
|---|---|
| `llms.txt` | 9 个物种条目（学名、命名人、IUCN 等级、摘要）+ 5 个参考页，构建时生成 |
| `robots.txt` | 显式放行 10 个 AI 爬虫，检索类与训练类都放行，并指向 sitemap |
| JSON-LD | 物种页 Article + Taxon + BreadcrumbList + FAQPage；分类页 CollectionPage + 9 项 ItemList |
| `sitemap.xml` | 14 条 URL，`lastmod` 用内容真实日期，不用构建日期 |

`lastmod` 曾经全站写成构建当天。Google 明确说这类字段不可靠时会整体忽略——写错比不写更糟，因为它教会爬虫不要信。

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

构建期之外还有两条，部署前必跑：

- `npm run mobile` —— CDP 在 360 / 390 / 414 三个宽度打开每个页面，量 `scrollWidth` 是否超出视口。移动端横向溢出桌面闸门看不见：分类页曾把两列网格写进内联样式，盖掉断点，手机上直接撑破屏幕。
- `npm run audit` —— 部署后打线上，查状态码、og:image、分享卡、sitemap 一致性。分享卡 404 就是它抓到的。

另外三处静态资源有构建期守卫，缺文件直接 `exit 1`：OG 卡（由 SEO 闸门查）、分享卡、尺寸对比图。这三样都是「手写映射表 + 缺失时静默降级」，不守就会静默少一块。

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
| Pexels 照片 | 9 | Pexels License | ✅ 明确允许商用 |
| Wikimedia Commons | 1 | CC BY-SA 4.0 | ✅ 已署名，页面可见 |
| AI 生成体型图 | 9 | 本站生成 | ⚠️ 第三方 API 条款未确认 |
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

**结果**：补强后平均词数从 1000–1200 提升到 1,400 以上（当前 1,421），补的是亚种、命名史、生态型、保护区这些只有该物种才有的信息。

## 已知局限

| 项 | 状态 |
|---|---|
| 雪豹 1 条文献无链接 | Cat News 特刊无 DOI，官网 PDF 已 404 |
| 图片多为保护区/动物园环境 | Pexels 野生素材有限 |
| AI 生成图的 API 条款 | 第三方代理，无法完全确认 |
| 正文定性描述无闸门 | 只能靠写作纪律 |
| 作者是团队名 | 无具名个人，E-E-A-T 仍偏弱 |
| 只有 GSC，没有页面级统计 | 看不到单页停留与来源，判断内容质量只能靠 GSC 的曝光与点击 |
| 已部署 | Cloudflare Pages，推送到 GitHub 即自动构建 |
| 3 处分布国家分歧 | 草原象 / 虎 / 黑猩猩的国家数 IUCN 与 MDD 不同。三页均已写明分歧并说明跟 IUCN，但分歧原因未查证 |
| 分享卡与 OG 卡是预生成文件 | 换头图后必须重跑 `npm run cards` / `npm run og`；闸门只查文件在不在，查不出内容过期 |
| 尺寸对比图是生成剪影 | 横向按实测体长锁定、纵向校正过，但形状本身不是解剖学测量 |

## 下一步

1. ~~上线~~ 已完成：Cloudflare Pages + GitHub 自动构建，13 条 URL 可访问。
2. ~~接 GSC~~ 已完成。现在看索引：新域名全部被发现通常要 1–4 周，重点盯「Crawled – currently not indexed」——那条才说明内容信号不足。
3. **补具名作者**。E-E-A-T 里唯一还空着的一项，也是最难伪造的一项。没有它，`author` 只能停在 Organization。
4. 外部链接。Authority 唯一的来源，站内做不到。周期以月计。
5. 根据索引数据决定是否铺量——如果单页承接不了长尾查询，问题在内容结构而非数量。
6. 商业化程度提高前，重做 AI 生成图（官方 API 或插画师）。
