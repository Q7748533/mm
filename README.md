# World Mammals

英文哺乳动物物种百科站的第一版原型。域名：worldmammals.com

包含 17 个页面：首页、分类索引页、总览页、关于页、方法页、隐私页、10 个物种页，以及 404 页。
`sitemap.xml`、`robots.txt`、`llms.txt` 由构建时生成，不手写。

数据核验记录见 `data/DATA-SOURCES.md`，里面记了每个数字的来源、已修正的错误、以及仍不确定的表述。

---

## 数据源规范

所有数据必须来自 `data/sources.json` 定义的五个源，**没有例外**：

| 源 | 负责 | 授权 |
|---|---|---|
| Mammal Diversity Database v2.5 | 分类、物种数、目/科/属 | CC BY 4.0 |
| IUCN Red List | 保护等级、criteria、分布国家、成熟个体数、趋势、海拔上下限 | IUCN 条款 |
| PanTHERIA | 体重、头体长、妊娠期、产仔数、断奶年龄、首次生育年龄、家域、最大寿命、活动节律 | 开放获取 |
| Natural Earth | 地图底图（仅海岸线） | Public domain |
| Crossref | DOI 验证 | 免费 API |

### facts 只能用这九个字段

```
Body mass / Head-body length / Gestation / Litter size /
Age at first birth / Home range / Lifespan / Elevation / Population
```

**闸门会拒绝任何其他字段名**，报错信息会列出可用字段。

### 五条硬规则

1. 数据源没有的字段，不写。**不能从搜索结果、二手网站或记忆里补数字。**
2. 每个 fact 必须带 `src`，指向本物种的参考文献。
3. 只有数据源给出范围时才写范围。PanTHERIA 给的是均值——写 `about X`，不要编造 `X–Y`。
4. 参考文献必须可验证：DOI 经 Crossref 反查，或链接可访问。
5. 站点上的数据源声明必须与实际使用一致。**不展示的源不写进声明。**

### 加新物种的流程

**数据**

1. 查 IUCN 官方页 → 写入 `data/iucn.json`（等级、criteria、评估日期、国家、成熟个体数、趋势、世代长度）
   - IUCN 把「extant resident」和「extant & reintroduced」分开列，两个都要抓，分别写进 `countriesExtant` / `countriesReintroduced`
   - 海拔上下限为空是常态，**空就不写 Elevation**，别从别处补
2. 查 PanTHERIA → 确认哪些字段有值（`-999` 表示缺失）
3. 只把有值的字段写进 `facts`，label 用上面九个标准名
4. 正文和 FAQ 里的数字必须与 facts 一致，或不写具体数字
5. 参考文献全部带 DOI 或可访问链接，DOI 必须过 Crossref 反查

**素材**

6. 头图放 `public/assets/img/hero-<slug>.jpg`（1920 宽），然后 `npm run images` 生成 webp 三档
   - **必须打开图片确认物种**，不能只看素材站的标题。雪豹那张的来源标题写 Leopard、描述写 Snow leopard，实际是远东豹——错了一个多月才被发现
   - 判据看形态：毛色、斑纹形状、尾巴粗细、四肢比例、生境。文字元数据不可靠
7. `heroPos` 决定取景。竖长容器会横向裁掉一大半，主体偏一侧时一定要调——写完先截图看头有没有被切
8. 重跑 `python tools/fetch_mdd.py`。`data/mdd.json` 是预抽取的子集，不重跑 `verify-mdd` 会报「MDD 中没有匹配到该物种」
9. `npm run og` 生成 1200×630 的 OG 卡（`FOCUS` 里可能要补取景）
10. `npm run cards` 生成 1080×1350 的 Pinterest 卡（`FOCUS` 里可能要补**横向**取景值）
11. **尺寸对比图**：`public/assets/img/cmp-<name>.png`，并在 `build.js` 的 `COMPARE` 里登记
    - 人物从已有对比图裁出来（`tools/make_compare_one.py` 会自动找），横向按实测头体长缩放，纵向按合理肩高校正
    - 漏登记会**直接中断构建**，不会再静默少一块——这条守卫是黑犀牛漏图之后加的
    - 图片宽高由构建时读 PNG 头得出，不再依赖 `data/compare.json` 那张手写表

第 9–11 步的产物都有构建期守卫：OG 卡由 SEO 闸门查、分享卡和对比图在 `build.js` 里直接 `exit 1`。
漏了就构建不过，不会等到线上才发现 404。

**校验**

12. `npm run build` —— 闸门会拦住越界字段、超长 description、不存在的 og:image、漏登记的对比图
13. `npm run verify-data`（PanTHERIA 区间）、`npm run verify-iucn`（国家比对）、`npm run verify-mdd`（分类交叉核对）、`npm run verify-refs`（DOI）
14. `npm run mobile` —— 新页面在三个宽度下不许横向溢出
15. 部署后 `npm run audit` —— 这一步会抓「分享卡片没生成」这类静态资源缺口，本地闸门查不到

**托管层配置（不在仓库里，重装或换账号要重做）**

- Cloudflare 单一重定向：`www.<域名>/*` → `https://<域名>/$1`，301，保留查询字符串
- 两个域名同时 200 会把信号劈成两半，GSC 里表现为「备用网页（有适当的规范标记）」。`npm run audit` 现在会检测这一条

**两个容易忘的**：`llms.txt` 和 `sitemap.xml` 由构建自动收录，不用手动改；但 OG 卡和分享卡是预生成文件，不重跑就一直是旧的。

## 离线数据（不进仓库）

两个 MDD 原始 CSV 共 74MB，不提交到 git。需要跑 `npm run mdd` / `npm run verify-mdd` 时先下载，放到 `data/`：

| 文件 | 用途 | 来源 |
|---|---|---|
| `MDD_v2.5_6904species.csv` | 主表：学名、目科属、分布国家、亚种 | [MDD v2.5 下载页](https://www.mammaldiversity.org/) |
| `Species_Syn_v2.5.csv` | 异名表：命名人、年份、异名关系 | 同上 |

版本必须对齐 **v2.5**。站点首页写的 6,904 就是这张主表的行数，换版本要同步改 `data/species.json` 的 `site.stats` 和文案。

其余 `data/*.json` 都是仓库内文件——`mdd.json`、`mdd-syn.json` 是从 CSV 抽取后的小体积结果，已提交，跑构建不需要 CSV。

## OG 分享卡（1200×630）

`npm run og` → `public/assets/og/<key>.jpg`

**为什么不复用文章头图**：X、Facebook、LinkedIn 的卡片按 **1.91:1** 裁。我们头图比例从 1.00（非洲象）到 1.60（雪豹）不等，直接复用会把象头象尾各切掉约四分之一。自己裁到 1.905:1 才能控制构图。

版式：照片铺满 + 底部与左侧压暗 + 品牌名 / 物种名 / 学名 / IUCN 徽章。纯色卡用于非物种页（分类、关于、隐私），避免多页共用同一张图。

每页一张，命名规则：

| 页面 | 文件 |
|---|---|
| 物种页 | `<slug>.jpg` |
| 首页 | `home.jpg` |
| 分类页 | `taxonomy.jpg` |
| 关于 / 隐私 | `about.jpg` / `privacy.jpg` |

`FOCUS` 字典控制每张图的垂直取景（0=顶部，1=底部）。象和黑猩猩是竖构图、主体偏上，取 0.28 / 0.30 才保住头。换头图后要重跑并肉眼确认。

闸门会检查：`og:image` 必须是绝对 URL 且文件真实存在、必须带 1200×630、`twitter:title/description/image` 三件套齐全。

## 分享卡片

每个物种页在 References 之后有一个分享区块，三个按钮：

| 按钮 | 行为 |
|---|---|
| **Download card** | Canvas 生成 1080×1350 PNG 并下载（浏览器端实时绘制） |
| **Share on X** | 打开 X 的 intent 链接（文字 + URL，X 会抓 og:image 显示大图） |
| **Pin it** | 打开 Pinterest 的 pin 按钮，media 指向**预生成**的 `assets/share/<slug>.jpg` |

卡片内容：头图背景 + 深色渐变、品牌名、物种名（衬线大字）、学名、IUCN 徽章、三项关键数据、域名。

### 为什么要预生成一份

Pinterest 的 pin 接口要求 `media` 是一个**公网可抓取的图片 URL**。Canvas 在浏览器里生成的是 blob，抓不到。

所以同一个版式做两份：

- **运行时**（`public/assets/js/share-card.js`）：纯 Canvas 实时绘制，给 Download 按钮用
- **预生成**（`tools/gen_cards.py`）：离线渲染成静态 JPEG，给 Pinterest 用

两者视觉一致，渐变遮罩参数相同（`gradient_mask()` 的 5 个 stop）。图片改动后重新跑一次：

```bash
npm run cards
```

输出 `public/assets/share/<slug>.jpg`，1080×1350、JPEG q88，单张 60–222KB。

**注意**：Canvas 绘制同源图片需要 http 服务。用 `file://` 直接打开页面时 `toDataURL()` 会因画布污染而失败——本地测试请用 `npm run preview`。

## 图片授权

三类素材，授权各不相同。完整清单见 `data/images-credit.json`。

### Pexels 照片（8 张）

[Pexels License](https://www.pexels.com/license/)：

- **允许**：商业与非商业用途、修改、无需署名
- **禁止**：出售未修改副本、暗示背书、在其他图库重新分发、用作商标

我们的用法逐条对照：

| 条款 | 我们的情况 |
|---|---|
| 用于网站 | ✅ 条款明确列出 "on your website, blog or app" |
| 商业用途 | ✅ 允许 |
| 修改（裁剪、转 WebP、调色） | ✅ 允许 |
| 暗示背书 | ✅ 无人物、无品牌 |
| 用作商标 | ✅ 品牌是文字 "World Mammals"，与图片无关 |

页脚保留了 "Photography via Pexels"——条款不要求署名，但写上更稳妥。

### AI 生成的体型对比图（7 张）

用图像生成模型为本站生成，不含可识别个人。

**风险提示**：底层模型的服务条款归生成内容给使用者，但我们是**通过第三方 API 代理**调用的，该代理的条款无法完全确认。目前按「可用」处理，如果将来商业化程度提高，建议改用官方 API 或委托插画师重做。

### Natural Earth 底图

Public domain，无使用限制。

## 目录结构

```
data/species.json      所有内容（首页文案、27 个目、物种数据、站点作者）
data/iucn.json         IUCN 保护等级与分布快照
data/pantheria.txt     PanTHERIA 生活史数据库
data/images.json       图片尺寸
data/compare.json      体型对比图尺寸
public/assets/css      样式
public/assets/js       交互脚本
public/assets/img      图片
build.js               生成脚本
validate.js            数据层闸门
seo.js                 产物层 SEO 闸门
content.js             内容层检查
faq.js                 FAQ 生成器
tools/                 图片处理、数据核验、闸门自测
dist/                  生成结果，发布这个目录
```

**作者署名**在 `data/species.json` 的 `site.author` 里改：

```json
"author": { "name": "World Mammals Editorial Team", "email": "hello@worldmammals.com" }
```

改这一处，会同步到每页的 `Article.author`、页脚署名行和 About 页。

**不要手动改 dist 里的文件**，每次运行 `node build.js` 都会覆盖。

---

## 加一个新物种

1. 图片放进 `public/assets/img/`，命名如 `hero-tiger.jpg`，宽度 1920px 左右
2. 打开 `data/species.json`，复制一个现有的物种对象，粘贴到 `species` 数组末尾
3. 改这几个字段：

| 字段 | 说明 |
|---|---|
| `slug` | 网址名，如 `tiger`，生成 `species/tiger.html` |
| `name` / `scientific` / `authority` | 英文名、学名、命名人 |
| `order` / `family` / `genus` | 分类 |
| `iucn` | `CR` `EN` `VU` `NT` `LC` `DD` 之一，决定徽章颜色 |
| `hero` | 头图文件名 |
| `tagline` | 一句话，物种页正文开头的衬线大字 |
| `summary` | 页面描述，用于搜索结果和社交分享 |
| `facts` | 左侧数据表，7 条以内最好 |
| `range` | 分布区：标题、地区列表、说明 |
| `sections` | 正文，每节有 `id` `title` `paras` |
| `related` | 相关物种的 slug |

4. 运行构建：

```bash
node build.js
```

5. 打开 `dist/index.html` 检查

---

## 改文案

- 首页大标题、副标题、三个数字：`data/species.json` 的 `site` 和 `build.js` 里的 `home` 模板
- 27 个目：`data/species.json` 的 `orders`
- 页脚、导航：`build.js` 里的 `nav()` 和 `footer()`

---

## 发布

**当前线上**：https://worldmammals.com ，托管在 Cloudflare Pages。

| 项 | 值 |
|---|---|
| Pages 项目 | `worldmammals` |
| 源仓库 | `github.com/Q7748533/mm`，分支 `main` |
| 构建命令 | `npm run build` |
| 输出目录 | `dist` |
| 临时域名 | `worldmammals.pages.dev` |

推送即发布——Cloudflare 监听 `main`，自动跑构建。**构建闸门不过，部署就失败，旧版本继续在线**，不会出现半成品。

### 手动发布（备用）

```bash
npm run build
npx wrangler pages deploy dist --project-name=worldmammals --branch=main
```

### 上线后巡检

```bash
npm run audit
```

爬一遍线上站点，检查本地闸门查不到的东西：每页是否 200（不是重定向）、canonical 是否指向自己、JSON-LD 能否解析、所有站内链接是否可达、`og:image` 和分享卡片的 URL 是否真的能抓、404 是否真的返回 404。

**线上特有的坑**：Cloudflare 的「电子邮件混淆」（Scrape Shield）会把页面里的邮箱地址——包括 `mailto:` 链接和正文里的裸地址——改写成 `/cdn-cgi/l/email-protection#...`，而该路径在 Pages 自定义域名下返回 404，链接直接死掉。修法是把地址包在 `<!--email_off-->` 和 `<!--/email_off-->` 之间。新增带邮箱的页面时别忘了这一层。

### 移动端布局检查

```bash
npm run preview   # 另开一个终端
npm run mobile
```

用 CDP 把 11 个页面在 360 / 390 / 414 三个宽度下各打开一次，量 `scrollWidth` 是否超过视口，超了就直接报出是哪个元素撑的。

**为什么需要单独一个检查**：桌面闸门只读 HTML 结构，看不出「手机上横向溢出」。分类页曾把 `grid-template-columns:repeat(2,1fr)` 写进内联样式——内联样式优先级高于媒体查询，`@media (max-width:720px)` 里的一列规则永远不生效，手机上强行两列，直接撑破屏幕。

两条由此定下的规矩：

1. **受断点控制的布局属性不许写在 `style=""` 里**。`seo.js` 现在会拦内联的 `grid-template-columns`。
2. **测量要用 `mobile: false`**。`Emulation.setDeviceMetricsOverride` 带 `mobile: true` 时，Chrome 会把超宽页面整体缩小去适配，溢出被藏起来，量不出问题——我第一次就是这么被骗过的。

另外注意：`msedge --headless --window-size=360,900 --screenshot` **不可信**。Windows 有最小窗口宽度，实际视口比 360 宽，截图却按 360 裁，看起来像溢出，其实是假象。要截图就用 CDP 的 `setDeviceMetricsOverride`。

### 几个线上才成立的约束

- **URL 不带 `.html`**。`/species/tiger` 而不是 `/species/tiger.html`。构建时会统一改写，闸门里也有两条检查（站内链接带 `.html` 直接拦截、canonical 必须与本页 URL 一致）。
- **`public/_headers`** 控制缓存：图片 30 天、CSS/JS 1 天、HTML 每次校验。改文件名没加 hash，所以没用 `immutable`。
- **`dist/` 不进仓库**，由构建生成。别用 GitHub Pages 直接托管，它没有 `_headers` 也没有自动构建。

上线后到 Google Search Console 提交 `sitemap.xml`（已自动生成，16 条 URL）。

---

## 外链策略

全站 83 条外链，指向 IUCN、DOI、MDD、PanTHERIA、Natural Earth。统一是：

```html
target="_blank" rel="noopener"
```

**没有 nofollow，这是故意的。**

nofollow 的作用是「我不为这个链接背书」。我们这些链接恰恰是背书——每个数字的来源都指过去，这是 E-E-A-T 的一部分。给自己引用的权威文献加 nofollow，等于告诉搜索引擎「我引了但我不认」，收益是零（Google 2009 年就把 nofollow 的权重雕刻玩法废了），损失是可信度信号。

该加 nofollow 的三种情况，我们一种都没有：付费/联盟链接（`rel="sponsored"`）、用户生成内容（`rel="ugc"`）、指向不可信站点。

`rel="noopener"` 是另一回事，属于安全——`target="_blank"` 不加它，被打开的页面能通过 `window.opener` 操纵我们的页面。这个必须加，已经全加了。

---

## GEO / AI 可读性

目标不是「被 AI 训练」，是「被 AI 引用」。为此做了四件事：

**1. 内容全部服务端渲染。** 纯静态 HTML，正文不依赖 JS。抓取器拿到什么，用户就看到什么。

**2. 结构化数据齐全。** 每个物种页一个 `@graph`，含 `Article` + `Taxon` + `BreadcrumbList` + `FAQPage`。`FAQPage` 对 AI 回答尤其有用——问答对本身就是可抽取的最小单元。首页有 `WebSite` + `Organization`，分类页有 `CollectionPage` + `ItemList`。

**3. `llms.txt`。** 给大模型的站点索引：一句话定位、五个数据源、每个物种一条（学名 + 命名人 + IUCN 等级 + 一句摘要）。由 `data/species.json` 生成，不会和数据脱节。格式见 [llmstxt.org](https://llmstxt.org/)。

**4. `robots.txt` 显式声明 AI 爬虫。** 通配 `Allow: /` 之外，逐个列出检索类（`OAI-SearchBot`、`ChatGPT-User`、`PerplexityBot`、`Claude-SearchBot`、`Claude-User`）和训练类（`GPTBot`、`ClaudeBot`、`Google-Extended`、`Applebot-Extended`、`CCBot`），全部放行。显式写出来是为了防止以后有人加规则时误伤。

`npm run audit` 会检查 `llms.txt` 是否存在、是否漏了物种页，以及 `robots.txt` 是否丢了 Sitemap 行或误屏蔽全站。

**还差的**：AI 引用高度依赖「同一个事实在多个独立来源出现」。我们现在是单点来源，短期内被引用的概率不高——这不是技术问题，是站点权重问题。


---

## 图片

全部来自 Pexels，免费商用、无需署名。页脚已统一标注来源。

选图原则：

- **物种页头图**：横向，主体居中或偏右，背景干净（页面左侧是文字栏）
- **首页卡片图**：竖构图，主体在画面中部，裁成 4:5 不会切到关键部位

---

## 分布地图

每个物种的 `range.points` 是一组经纬度。构建时会换算成 SVG 圆点，叠在一张世界底图上。

```json
"points": [
  { "lat": 42.0, "lon": 80.0 },
  { "lat": 38.5, "lon": 73.0 }
]
```

底图由 `tools/gen_map.py` 生成，数据源是 Natural Earth 的陆地多边形。**只画海岸线，不画国界、不标国名**，所以不存在领土要素错绘的问题。改地图只需要改 `points`。

重新生成底图（一般不需要）：

```bash
python tools/gen_map.py
```

## 图片

`tools/prep_images.py` 会把 `public/assets/img/` 里的 jpg 批量转成 webp，并把宽高写进 `data/images.json`（构建时用来生成 `width`/`height` 属性，避免布局抖动）。

新加图片后跑一次：

```bash
python tools/prep_images.py
node build.js
```

## 内容字段说明

除了正文 `sections`，每个物种还可以有：

- `diet` — 一句话概括食性，用于 FAQ 的 "What does it eat?"
- `updated` — 最后更新日期，`YYYY-MM-DD`。写进 `Article.dateModified`，也显示在页面上
- `heroAlt` — 头图的具体描述（不要只写物种名）
- `heroPos` — 头图的 `object-position`，控制窄屏裁切时保留哪一块。雪豹主体偏左用 `30% 45%`，正面构图用 `50% 38%`
- `facts[].src` — 指向 `references` 的索引，渲染成上标引注
- `similar` — 相似物种对比表（`rows` 里每条含 `name` / `sci` / `key`）
- `references` — 参考文献列表（`text` + 可选的 `url`）

侧栏的种群趋势箭头来自 `data/iucn.json` 的 `trend` 字段（`Decreasing` / `Increasing` / `Stable` / `Unknown`），不在物种数据里重复维护。

## 体型对比图

物种页 Identification 一节后面有一张**整图**：1.75 m 成年男性与该物种并排站在同一条基线上，按真实比例绘制，深色背景 + 金色剪影，透明底融入页面。

图片定义在 `build.js` 的 `COMPARE` 常量：

```js
const COMPARE = {
  'snow-leopard': { file: 'cmp-snow-leopard.png', alt: '...' },
  'african-bush-elephant': { file: 'cmp-elephant.png', alt: '...' },
  orca: { file: 'cmp-orca.png', alt: '...' }
};
```

尺寸从 `data/compare.json` 读取（由处理脚本生成），用于 `<img>` 的 width/height 属性，避免布局抖动。

### 怎么生成

1. `tools/_gen.py` 调图像生成 API，**一张图里同时画人和动物**，prompt 里说明比例倍数
2. `tools/make_compare.py` 把深色背景转透明（按四角估算背景色，按颜色距离生成 alpha）、裁到内容边界、统一染成金色

```bash
set IMAGE_API_KEY=你的key
python tools/_gen.py "_gen/cmp-tiger.png" "Minimalist museum-style size comparison illustration. A 1.75 m adult man standing beside a Bengal tiger, side view, both facing right, aligned on the same horizontal ground line. ... solid warm gold silhouettes ... on a pure black background. No text, no shadow, no frame."
python tools/make_compare.py
```

**关键**：人和动物必须在同一张图里生成。分开生成再拼，人形会像"人棍"——AI 单独画人时容易退化成柱状轮廓，但画"人和动物的场景"时会给出完整的人形。

## FAQ 是怎么生成的

`faq.js` 按三层结构自动生成，不需要手写：

| 层级 | 问题 | 数据来源 | 缺失时 |
|---|---|---|---|
| 底座 | How big is it? | `facts` 里的肩高/体长/体重 | 三个都没有则跳过 |
| 底座 | Where does it live? | `range.headline` + `countries` | 无 range 则跳过 |
| 底座 | What does it eat? | `diet` | 无 diet 则跳过 |
| 底座 | What family is it in? | `family` + `order` | — |
| 条件 | Is it endangered? | `iucn` + `iucnYear` | 按 EX/CR/EN/VU/NT/LC/DD 分别措辞 |
| 条件 | How many are left? | `facts` 里的 Population | 无则跳过 |
| 针对性 | How do you tell it from X? | `similar.rows` 每行生成一条 | 无 similar 则跳过 |

所以每个物种的问题数不同——雪豹和虎鲸 9 条，草原象 8 条（没有 mature individuals 数据）。**数量不一样是对的，说明是按数据生成，不是套模板。**

生成结果同时输出 `FAQPage` 结构化数据。

`content.js` 会检查：FAQ 少于 4 条、问题过短、答案过短、答案含 `undefined`/`NaN`，都会报错。

### 手写覆盖

自动生成的答案语法正确但偏机械。想让某几条更自然，可以在物种数据里加 `faq` 数组，按 `id` 覆盖对应问题：

```json
"faq": [
  {
    "id": "size",
    "a": "Adults weigh 25 to 55 kg — heavier than most dogs, packed into a body 75 to 150 cm long...",
    "src": [2]
  }
]
```

可用的 `id`：`size`、`range`、`diet`、`family`、`status`、`population`、`similar-0`（依次类推）。

不写 `id` 只写 `q` 和 `a`，会作为新问题追加到末尾。

**闸门会检查两件事**：

1. 手写答案里出现的每个数字，必须能在 `facts` / `range` / `summary` / `sections` / `iucnYear` 中找到——防止手写内容和数据层打架
2. `src` 必须指向存在的参考文献，没标 `src` 会警告

所以手写可以自由发挥措辞，但数字不能凭空来。

这两块是应对 Google「内容是否可核查」判断的关键，新物种请务必填。

---

## 构建闸门

`node build.js` 会先跑一遍校验（`validate.js`）。**只要有一条硬性规则不通过，构建立刻终止，一个文件都不写** —— 不会出现"网站更新了一半"的状态。

单独校验、不构建：

```bash
npm run check
```

闸门自身的测试（故意破坏 14 种数据，确认都被拦住）：

```bash
npm test
```

### 硬性规则（不通过就拦）

| 规则 | 原因 |
|---|---|
| `references` 少于 3 条 | 无可核查来源的页面不允许上线 |
| `references` 全部没有链接 | 读者无法验证，等于没有引用 |
| 正文少于 600 词 | 薄内容铺量会触发 Google 的规模化内容滥用判定 |
| `sections` 少于 3 节，或单段少于 60 字符 | 防止空壳段落 |
| `range.points` 为空，或经纬度越界 | 分布图会画错或画空 |
| `facts` 少于 5 条 | 侧栏数据表不完整 |
| `slug` 重复或格式非法 | 会覆盖已有页面 |
| `related` 指向不存在的物种 | 死链 |
| `hero` 图片文件不存在 | 页面会开天窗 |
| `iucn` 代码非法、`iucnYear` 异常 | 保护等级是最核心的事实 |
| 正文含 `TODO` / `待补充` 等占位符 | 防止半成品混进生产 |

### 警告（不拦，但会打印）

- 正文少于 1000 词
- `references` 有链接的比例低于一半
- 缺少 `similar` 对比表
- `related` 为空
- `facts` 单条 value 超过 40 字符

## SEO 校验

构建顺序是：**数据校验 → 渲染到内存 → SEO 校验 → 全部通过才写盘**。所以页面被拦下时，`dist/` 里一个字节都不会变。

### 硬性规则

| 规则 | 原因 |
|---|---|
| `title` 缺失或与其它页面重复 | 重复标题会让 Google 二选一，另一页失去排名 |
| `description` 缺失或重复 | 同上 |
| H1 不是恰好 1 个 | 多个 H1 会稀释主题信号 |
| 可索引页面缺 canonical，或不是绝对 https URL | 无法声明规范网址 |
| `og:image` 缺失或不是绝对 URL | 社交分享会抓不到图 |
| 任一 `img` 缺 `alt` 属性 | 无障碍与图片搜索双重损失 |
| 任一 `img` 缺 `width`/`height` | 造成 CLS，影响 Core Web Vitals |
| 站内链接指向不存在的页面 | 死链浪费抓取预算 |
| 引用的 CSS / JS / 图片不存在 | 页面会坏 |
| 可索引页面不在 sitemap 中，或 sitemap 里的 URL 没有对应文件 | 两边必须一致 |
| JSON-LD 无法解析 | 结构化数据失效 |

### 警告

- `title` 超过 65 字符（搜索结果截断）、短于 15 字符
- `description` 超出 70–165 字符区间
- 站内页面链接少于 3 个
- 两页正文词集相似度超过 55%（重复内容风险）

### 自测

```bash
npm test
```

会跑两套：`test-gate.js` 破坏数据层 14 种情况，`test-seo.js` 对真实产物注入 13 种缺陷，确认每一类都能被拦住。

## 内容层检查

格式合规不等于内容合格。`content.js` 在构建时额外做三件事：

### 1. 摘要与正文一致性

- `summary` 里出现的数字，必须在正文中出现（否则报错——摘要承诺了正文没讲的事）
- `summary` 的实词在正文中的覆盖率低于 40% 时警告

### 2. 可移植句检测

把正文切成句子，逐句判断它是否含**具体信息**：数字（含英文拼写）、地名、学名、专名。

不含任何具体信息的句子，换个物种名也成立——这类句子占比超过 60% 就警告，并给出最长的一例。

这是对「套模板」的正面检测。词集相似度抓不到的问题（同一句式换名词），这个能抓到。

### 3. 数据可追溯

`facts` 的每一项可以带 `src` 字段，值是 `references` 的索引：

```json
{ "label": "Weight", "value": "25–55 kg", "src": 2 }
```

构建时会渲染成上标引注，读者点一下跳到对应文献。`src` 越界会直接报错；含数字但没标 `src` 会警告。

### 4. 正文数字溯源

`checkBodyNumbers` 提取正文里所有数字，逐个检查是否出现在允许的来源中：`facts` 的值、`range` 的国家列表、`summary`、`diet`、参考文献标题、IUCN 快照数据。

**豁免**：年份（1700–2035）、小数字（≤12，用于列举）。

不在来源里的数字会警告，列出具体是哪些。如果某个数字确实来自某篇文献但没进 facts，可以在该参考文献上加 `supports` 字段：

```json
{ "text": "Chase, M. J. et al. (2016)...", "url": "...", "supports": ["352000", "30"] }
```

这样检查器就会认可这两个数字，同时来源也记录在案。

**局限**：这是正则 + 白名单的启发式检查，只能抓数字。定性描述（「尾巴几乎和身体一样长」「耳朵是它的签名特征」）机器管不了，仍然靠写作时自觉。

### 5. 叙述层检查

`checkEditorial` 拦七类写作毛病：

| 类别 | 例子 |
|---|---|
| 主观审美形容词 | magnificent, majestic, breathtaking |
| 主观评价词 | iconic, beloved, fascinating, remarkable |
| 情绪化副词 | sadly, unfortunately, tragically |
| 陈词滥调 | plays a crucial role, a testament to, important indicator |
| 冗余引导语 | it is worth noting, needless to say |
| 第一人称 | we believe, in our view |
| 模糊时间 / 空泛归因 / 夸张副词 | in recent years, due to human activities, significantly |

这些直接报错，阻断构建。自测：`node tools/test-editorial.js`（8 种写法，全部拦截）。

**试过但放弃的规则**：绝对化词（the only / always / never / every）。实测 11 处全是合理的事实陈述——「the only bear that lives on sea ice」是准确的，「every ocean」是 IUCN 的分布描述。误报率 100%，规则删掉了。

**这类检查的边界**：抓的是**表面特征**，不是**内容正确性**。能防住「AI 味」和空话，防不住「说得漂亮但是错的」。

### 文献真实性核验

```bash
npm run verify
```

把每条参考文献的 DOI 拿到 Crossref 反查，比对论文标题。**编造的 DOI 查不到，引错的论文标题对不上。** 需要联网，不纳入构建流程，建议每次加完新物种手动跑一次。

### 分类字段核验（MDD）

```bash
npm run mdd          # 解析 CSV → data/mdd.json
npm run verify-mdd   # 比对 order / family / genus
```

**准备数据**：从 [Zenodo](https://zenodo.org/records/17033774) 下载核心物种表（约 8–9 MB，文件名形如 `MDD_v2.x_XXXXspecies.csv`），放到 `data/mdd.csv`，然后跑 `npm run mdd`。

脚本会提取每个物种的 `sciName` / `order` / `family` / `genus` / `iucnStatus` / `countryDistribution`，写进 `data/mdd.json`。

**没有 CSV 时 `verify-mdd` 会自动跳过**，不阻断构建。

用途：分类修订会漏。雪豹 2017 年从 `Uncia` 并入 `Panthera`，如果页面上还写着 `Uncia uncia`，这个脚本会报错。物种数到 30 个以上时，这个校验会比人工检查可靠。

### 数字真实性核验

```bash
npm run verify-data
```

用 **PanTHERIA**（Jones et al. 2009，哺乳动物生活史数据库）比对侧栏里的可量化字段：体重、头体长、妊娠期、寿命。

数据文件在 `data/pantheria.txt`，来源：

```
https://esapubs.org/archive/ecol/E090/184/PanTHERIA_1-0_WR05_Aug2008.txt
```

比对逻辑是「页面写的区间是否覆盖数据库的实测值」，容差 5%。覆盖不了的按偏差分级：小于 25% 提示，大于 25% 报错。

这一项才是真正意义上的「数据对比」——不靠任何人判断，直接和学界数据集对账。

**局限**：PanTHERIA 是 2008 年发布的，字段有限（只有形态、生活史、地理范围），且部分物种用的是旧学名（雪豹记为 *Uncia uncia*）。行为描述、保护现状、种群数量不在其中，仍要靠 IUCN 和文献。

### 保护等级与分布核验

```bash
npm run verify-iucn
```

比对两件事：**保护等级**（不一致直接报错，阻断构建）和**分布国家列表**（差异报警告）。

数据来源是 `data/iucn.json` 快照，从 IUCN 官方物种页抓取，含抓取日期。

**为什么用快照而不是 API**：IUCN 官方 API v4 需要申请 token，且站点有 Cloudflare 防护，匿名请求一律返回 403。商业用途的申请未获通过，因此不接入 API。

### 快照怎么保持更新

没有 API 的情况下，靠两件事：

**一、构建时强制检查时效。** `iucn.json` 里的 `fetched` 字段：

- 超过 180 天 → 警告
- 超过 365 天 → **报错，阻断构建**

这条规则保证网站不会带着过期数据上线。

**二、Wikipedia 漂移预警。**

```powershell
powershell -ExecutionPolicy Bypass -File tools/refresh-iucn.ps1
```

这个脚本拉取每个物种在 Wikipedia 的保护状态，与本地快照比对。Wikipedia 不是权威源，但它的状态通常跟 IUCN 同步——**两边不一致就说明 IUCN 很可能已重新评估**，需要人工去官方页面核实。

```
快照抓取日期: 2026-12-02
距今: 1 天

OK    snow-leopard             快照=VU  Wikipedia=VU
OK    african-bush-elephant    快照=EN  Wikipedia=EN
OK    orca                     快照=DD  Wikipedia=DD

比对 3 个，发现 0 处漂移
```

发现漂移时的处理步骤：

1. 打开脚本输出的官方页面链接，确认最新等级和评估日期
2. 更新 `data/iucn.json` 对应物种的 `category` / `criteria` / `assessed` / `published`
3. 把 `fetched` 改成今天
4. 重新构建

**注意**：这个脚本必须用 PowerShell 跑。Node 直连 Wikipedia 会被阻断（系统代理只对 PowerShell 生效）。

---

## 下一步可以做的

- 把物种数从 3 扩到 300，模板不用改，只加数据
- 分布地图：接入 IUCN / GBIF 的分布数据，做成可交互地图（这是这个域名真正的护城河）
- 搜索：目前是前端过滤，物种超过 200 个后要换成构建时生成的静态索引
