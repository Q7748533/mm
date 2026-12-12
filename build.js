const fs = require('fs');
const path = require('path');
const { validate, report } = require('./validate');
const { checkSeo } = require('./seo');
const { checkContent } = require('./content');
const { checkIucn } = require('./tools/verify-iucn');
const { buildFaq } = require('./faq');

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'species.json'), 'utf8'));
const images = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'images.json'), 'utf8'));
const iucnData = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'iucn.json'), 'utf8'));


const check = validate(data, { imgDir: path.join(ROOT, 'public', 'assets', 'img') });
const contentCheck = checkContent(data);
const iucnCheck = checkIucn(data.species, { quiet: true });
if (check.errors.length || contentCheck.errors.length || iucnCheck.errors.length) {
  report({
    errors: check.errors.concat(contentCheck.errors, iucnCheck.errors),
    warnings: []
  });
  console.error('\n构建终止：未写入任何文件。修复上述错误后重试。');
  process.exit(1);
}

const IUCN_COLOR = { CR: '#A63A32', EN: '#C0553F', VU: '#C19A4B', NT: '#8A9A5B', LC: '#6E8B5A', DD: '#7E7A72' };
const SITE = 'https://worldmammals.com';
// MDD v2.5 承认的物种总数，取自 site.stats 第一项（"6,904"）。
// 文案里所有总数都从这里来，换版本时只改数据，不用翻代码。
const TOTAL_SPECIES = Number(String(data.site.stats[0].value).replace(/[^0-9]/g, ''));
const TOTAL_SPECIES_TXT = TOTAL_SPECIES.toLocaleString('en-US');

const AUTHOR = data.site.author || { name: 'World Mammals Editorial Team', email: 'hello@worldmammals.com' };
const HUMAN_HEIGHT = 1.75;

const COMPARE = {
  'snow-leopard': {
    file: 'cmp-snow-leopard.png',
    alt: 'A 1.75 m adult man standing beside a snow leopard, both drawn to scale'
  },
  'african-bush-elephant': {
    file: 'cmp-elephant.png',
    alt: 'A 1.75 m adult man standing beside an African bush elephant, both drawn to scale'
  },
  orca: {
    file: 'cmp-orca.png',
    alt: 'A 1.75 m adult man standing beside an orca, both drawn to scale'
  },
  'polar-bear': {
    file: 'cmp-polar-bear.png',
    alt: 'A 1.75 m adult man standing beside a polar bear, both drawn to scale'
  },
  'giant-panda': {
    file: 'cmp-giant-panda.png',
    alt: 'A 1.75 m adult man standing beside a giant panda, both drawn to scale'
  },
  tiger: {
    file: 'cmp-tiger.png',
    alt: 'A 1.75 m adult man standing beside a tiger, both drawn to scale'
  },
  chimpanzee: {
    file: 'cmp-chimpanzee.png',
    alt: 'A 1.75 m adult man standing beside a chimpanzee, both drawn to scale'
  },
  'black-rhinoceros': {
    file: 'cmp-black-rhino.png',
    alt: 'A 1.75 m adult man standing beside a black rhinoceros, both drawn to scale'
  },
  platypus: {
    file: 'cmp-platypus.png',
    alt: 'A 1.75 m adult man standing beside a platypus, both drawn to scale'
  },
  lion: {
    file: 'cmp-lion.png',
    alt: 'A 1.75 m adult man standing beside a lion, both drawn to scale'
  }
};

// 对比图靠这张手写映射表接入，漏一个物种不会报错，只会静默少一块内容。
// 黑犀牛就是这么漏的，所以这里直接拦。
{
  // compare:false 是显式豁免（例如生成剪影的接口不可用）。只允许显式写，不允许漏写。
  const optedOut = data.species.filter((s) => s.compare === false);
  if (optedOut.length) {
    console.warn(`注意：${optedOut.length} 个物种暂无尺寸对比图（compare:false）：${optedOut.map((s) => s.slug).join(', ')}`);
  }
  const missing = data.species.filter((s) => !COMPARE[s.slug] && s.compare !== false);
  if (missing.length) {
    console.error(`缺少尺寸对比图配置：${missing.map((s) => s.slug).join(', ')}`);
    console.error('在 build.js 的 COMPARE 里补一条，并确认 public/assets/img 下有对应文件。');
    process.exit(1);
  }
  const noFile = data.species
    .filter((s) => COMPARE[s.slug])
    .map((s) => COMPARE[s.slug].file)
    .filter((f) => !fs.existsSync(path.join(ROOT, 'public', 'assets', 'img', f)));
  if (noFile.length) {
    console.error(`对比图文件不存在：${noFile.join(', ')}`);
    process.exit(1);
  }
}

// 分享卡的路径是 share-card.js 在浏览器里按 slug 拼出来的，构建过程看不到它。
// 少一张只会静默 404，所以在这里拦。OG 卡不用单独守——SEO 闸门会检查 og:image 文件是否存在。
{
  const missingShare = data.species
    .map((s) => s.slug)
    .filter((slug) => !fs.existsSync(path.join(ROOT, 'public', 'assets', 'share', slug + '.jpg')));
  if (missingShare.length) {
    console.error(`缺少分享卡片：${missingShare.join(', ')}`);
    console.error('运行 npm run cards 生成 1080×1350 的 Pinterest 卡。');
    process.exit(1);
  }
}

const HUMAN_MARKUP = `
  <circle cx="0" cy="1.63" r="0.10"/>
  <path d="M-0.19 1.50 L0.19 1.50 L0.15 0.92 L-0.15 0.92 Z"/>
  <rect x="-0.135" y="0" width="0.115" height="0.93" rx="0.02"/>
  <rect x="0.02" y="0" width="0.115" height="0.93" rx="0.02"/>`;

// 读 PNG 头拿宽高（IHDR 在固定偏移），免得再维护一张尺寸表
function pngSize(file) {
  try {
    const b = fs.readFileSync(file);
    if (b.length > 24 && b.toString('ascii', 12, 16) === 'IHDR') {
      return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    }
  } catch (e) {
    /* 文件不在，交给上面的守卫报错 */
  }
  return { w: 1400, h: 600 };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// 属性值用：esc 不处理引号，标题里一旦出现 " 就会把属性截断
const escA = (s) => esc(s).replace(/"/g, '&quot;');

function fmtDate(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function pic(name, opts) {
  const o = opts || {};
  const m = images[name] || { w: 1600, h: 1000, variants: [] };
  const base = o.base || '';
  const sizes = o.sizes || '100vw';
  const variants = (m.variants || []).filter((v) => v.file.endsWith('.webp'));
  const srcset = variants.map((v) => `${base}assets/img/${v.file} ${v.w}w`).join(', ');
  const source = srcset ? `<source type="image/webp" srcset="${srcset}" sizes="${sizes}">` : '';
  const attrs = o.priority
    ? ' fetchpriority="high" decoding="sync"'
    : o.lazy
      ? ' loading="lazy" decoding="async"'
      : ' decoding="async"';
  return `<picture>${source}<img src="${base}assets/img/${name}" width="${m.w}" height="${m.h}" alt="${esc(o.alt || '')}"${attrs}></picture>`;
}

function sizeChart(s, base) {
  const c = COMPARE[s.slug];
  if (!c) return '';
  const b0 = base || '';
  // 尺寸直接从 PNG 头读。原来靠 data/compare.json 这张手写表，
  // 新图没登记就退回 1400x600，比例错了会让图片加载时跳一下。
  const dims = pngSize(path.join(ROOT, 'public', 'assets', 'img', c.file));

  const facts = s.facts || [];
  const dim = facts.find((f) => /shoulder/i.test(f.label)) || facts.find((f) => /^length|head.*body/i.test(f.label));
  const cap = dim ? ` ${s.name} ${dim.label.toLowerCase()}: ${dim.value}.` : '';

  return `
      <figure class="size-chart">
        <img src="${b0}assets/img/${c.file}" width="${dims.w}" height="${dims.h}" alt="${esc(c.alt)}" loading="lazy" decoding="async">
        <figcaption>Adult human 1.75 m, for scale.${esc(cap)}</figcaption>
      </figure>`;
}

function preloadTag(name, sizes, base) {
  const m = images[name];
  if (!m || !Array.isArray(m.variants) || !m.variants.length) return '';
  const srcset = m.variants.map((v) => `${base}assets/img/${v.file} ${v.w}w`).join(', ');
  return `<link rel="preload" as="image" type="image/webp" imagesrcset="${srcset}" imagesizes="${sizes}">`;
}

function nav(base) {
  return `<header class="nav">
  <a class="brand" href="${base}index.html">World Mammals <span>field guide</span></a>
  <nav class="nav-links">
    <a href="${base}taxonomy.html">Species</a>
    <a href="${base}taxonomy.html#orders">Taxonomy</a>
    <a href="${base}about.html">About</a>
  </nav>
</header>`;
}

function footer(base) {
  return `<footer class="footer">
  <div class="wrap">
    <div class="footer-top">
      <div>
        <div class="footer-brand">World Mammals</div>
        <p class="footer-note">An independent field guide to the class Mammalia. Taxonomy from the Mammal Diversity Database v2.5 (CC BY 4.0); conservation status and distribution from the IUCN Red List; measurements from PanTHERIA; basemap from Natural Earth.</p>
      </div>
      <div class="footer-links">
        <div class="footer-col">
          <h4>Browse</h4>
          <a href="${base}taxonomy.html">All species</a>
          <a href="${base}taxonomy.html#orders">Orders</a>
          <a href="${base}list-of-mammals.html">How many mammals</a>
          <a href="${base}about.html">About</a>
          <a href="${base}method.html">Method</a>
        </div>
        <div class="footer-col">
          <h4>Sources</h4>
          <a href="https://www.mammaldiversity.org" target="_blank" rel="noopener">Mammal Diversity Database</a>
          <a href="https://www.iucnredlist.org" target="_blank" rel="noopener">IUCN Red List</a>
          <a href="https://esapubs.org/archive/ecol/E090/184/" target="_blank" rel="noopener">PanTHERIA</a>
          <a href="https://www.naturalearthdata.com" target="_blank" rel="noopener">Natural Earth</a>
        </div>
        <div class="footer-col">
          <h4>Site</h4>
          <a href="${base}privacy.html">Privacy</a>
        </div>
      </div>
    </div>
    <div class="footer-bot">
      <span>&copy; ${new Date().getFullYear()} worldmammals.com</span>
      <span>Photography via Pexels, except where credited. Text is original.</span>
    </div>
  </div>
</footer>`;
}

function page({ title, description, base, body, canonical, ogImage, ogType, ogAlt, jsonld, noindex, preload }) {
  // OG 图单独出，不复用文章头图：X / Facebook 按 1.91:1 裁，
  // 头图比例从 1.00 到 1.60 不等，直接复用会把象头和象尾切掉。
  const imgName = ogImage || 'home.jpg';
  const img = `${SITE}/assets/og/${imgName}`;
  const ogKind = ogType || 'article';
  const alt = escA(ogAlt || title);
  const hasCanon = canonical !== null && canonical !== undefined;
  const urlPath = hasCanon ? canonical : '404.html';
  const canonTag = hasCanon ? `<link rel="canonical" href="${SITE}/${canonical}">` : '';
  const robotsTag = noindex ? '<meta name="robots" content="noindex">' : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${canonTag}${robotsTag}
${preload || ''}
<meta property="og:type" content="${ogKind}">
<meta property="og:site_name" content="World Mammals">
<meta property="og:title" content="${escA(title)}">
<meta property="og:description" content="${escA(description)}">
<meta property="og:image" content="${img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta property="og:url" content="${SITE}/${urlPath}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escA(title)}">
<meta name="twitter:description" content="${escA(description)}">
<meta name="twitter:image" content="${img}">
<meta name="twitter:image:alt" content="${alt}">
<meta name="theme-color" content="#0a0a0b">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><rect width='32' height='32' fill='%230a0a0b'/><text x='16' y='23' font-family='Georgia,serif' font-size='19' fill='%23c19a4b' text-anchor='middle'>W</text></svg>">
<link rel="stylesheet" href="${base}assets/css/main.css">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld)}</script>` : ''}
</head>
<body>
${nav(base)}
${body}
${footer(base)}
<script src="${base}assets/js/main.js"></script>
</body>
</html>`;
}

/* ---------------- home ---------------- */

const NUMWORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const nAccounts = data.species.length;
const nWord = NUMWORD[nAccounts] || String(nAccounts);
const nWordCap = nWord.charAt(0).toUpperCase() + nWord.slice(1);

const featured = data.species.map((s) => `
    <a class="card reveal" href="species/${s.slug}.html">
      <div class="card-media">
        ${pic(s.card || s.hero, { alt: s.name, lazy: true, sizes: '(max-width: 720px) 100vw, (max-width: 980px) 50vw, 33vw' })}
        <span class="card-badge" style="color:${IUCN_COLOR[s.iucn]};border-color:${IUCN_COLOR[s.iucn]}">${s.iucnLabel}</span>
      </div>
      <div class="card-body">
        <div>
          <h3>${esc(s.name)}</h3>
          <div class="sci">${esc(s.scientific)}</div>
        </div>
        <span class="arrow">&rarr;</span>
      </div>
    </a>`).join('');

const orderItems = data.orders.map((o) => `
    <a class="order-item" href="taxonomy.html#${o.latin.toLowerCase()}">
      <b>${o.latin}</b><span>${esc(o.common)}</span>
    </a>`).join('');

const stats = data.site.stats.map((s) => `
      <div class="stat"><b>${s.value}</b><span>${s.label}</span></div>`).join('');

const home = page({
  title: 'World Mammals — a field guide to the world\'s mammals',
  description: data.site.description,
  base: '',
  canonical: '',
  ogImage: 'home.jpg',
  ogType: 'website',
  preload: preloadTag('hero-orca.jpg', '100vw', ''),
  jsonld: {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': SITE + '/#website',
        url: SITE + '/',
        name: 'World Mammals',
        description: data.site.description,
        inLanguage: 'en',
        publisher: { '@id': SITE + '/#organization' }
      },
      {
        '@type': 'Organization',
        '@id': SITE + '/#organization',
        name: AUTHOR.name,
        url: SITE + '/about',
        email: AUTHOR.email,
        description: 'An independent reference project covering the class Mammalia.'
      }
    ]
  },
  body: `
<main>
  <section class="hero">
    <div class="hero-media">
      ${pic('hero-orca.jpg', { alt: 'An orca surfacing in calm water beneath snow-covered mountains', sizes: '100vw', priority: true })}
    </div>
    <div class="hero-inner wrap">
      <p class="eyebrow">A field guide to the class Mammalia</p>
      <h1 class="display">The mammals<br>of the world.</h1>
      <p class="lede">${TOTAL_SPECIES_TXT} species across 27 orders. Each account here is built around one question: where does this animal still live, and how much room is left.</p>
      <div class="hero-foot">
        <form class="search" data-search-form data-base="">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>
          <input type="search" placeholder="Search a species, e.g. snow leopard" aria-label="Search species">
        </form>
        <span class="credit">Orca, Norwegian Sea — photograph via Pexels</span>
      </div>
    </div>
  </section>

  <div class="wrap">
    <div class="stats">${stats}</div>
  </div>

  <section class="section" id="species">
    <div class="wrap">
      <div class="section-head">
        <div>
          <p class="eyebrow">Selected accounts</p>
          <h2 class="section-title">${nWordCap} accounts, ${nWord} pressures.</h2>
        </div>
        <p>A cat that hunts above the tree line, an elephant that needs room to walk, an orca that ranges every ocean. Each account ends the same way: where the animal still lives, and how much of that is left.</p>
      </div>
      <div class="cards">${featured}
      </div>
    </div>
  </section>

  <section class="strip">
    ${pic('banner-quiet-sea.jpg', { alt: 'Two orcas travelling through still water', lazy: true, sizes: '100vw' })}
    <div class="wrap">
      <p class="eyebrow">Why this site exists</p>
      <h2 class="section-title">A description tells you what an animal is. A map tells you whether it still exists.</h2>
      <p class="lede">Most species pages stop at appearance and diet. We start there and end with range — country by country, elevation band by elevation band, and what has been lost inside it.</p>
    </div>
  </section>

  <section class="section" id="orders">
    <div class="wrap">
      <div class="section-head">
        <div>
          <p class="eyebrow">Taxonomy</p>
          <h2 class="section-title">The 27 living orders.</h2>
        </div>
        <p>Following the Mammal Diversity Database v2.5. Cetaceans sit inside Artiodactyla, not beside it — the whales are hooved animals that went back to sea.</p>
      </div>
      <div class="orders">${orderItems}
      </div>
    </div>
  </section>

  <section class="section" id="about">
    <div class="wrap">
      <div class="section-head start">
        <div>
          <p class="eyebrow">About</p>
          <h2 class="section-title">How the<br>accounts are built.</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:26px">
            <span class="tag">MDD v2.5</span>
            <span class="tag">IUCN Red List</span>
            <span class="tag">PanTHERIA</span>
            <span class="tag">Natural Earth</span>
          </div>
        </div>
        <div>
          <p style="max-width:46ch;font-size:14.5px;color:var(--dim);line-height:1.85">Every account is assembled from four sources: taxonomy and the species count from the Mammal Diversity Database v2.5 (CC BY 4.0); conservation status and national distribution from the IUCN Red List, captured at the date shown on each page; life-history measurements from PanTHERIA (Jones et al. 2009); and the distribution basemap from Natural Earth (public domain).</p>
          <p style="max-width:46ch;font-size:14.5px;color:var(--dim);line-height:1.85;margin-top:20px">Each account carries its own reference list, so a number can be traced back to the paper or assessment it came from. Photography comes from Pexels, except one image used under CC BY-SA 4.0 from Wikimedia Commons; the credit is shown on the account.</p>
        </div>
      </div>
    </div>
  </section>
</main>`
});

/* ---------------- taxonomy ---------------- */

const speciesRows = data.species.map((s) => `
      <a class="rel" href="species/${s.slug}.html" data-name="${esc(s.name)} ${esc(s.scientific)} ${esc(s.order)}">
        ${pic(s.card || s.hero, { alt: '', lazy: true, sizes: '160px' })}
        <div>
          <b>${esc(s.name)}</b>
          <span>${esc(s.scientific)}</span>
          <div style="margin-top:8px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${IUCN_COLOR[s.iucn]}">${s.iucnLabel}</div>
          <p class="rel-sum">${esc(s.summary)}</p>
        </div>
      </a>`).join('');

const taxonomy = page({
  title: 'Species and taxonomy — World Mammals',
  description: 'Browse every mammal species account and the 27 living orders of the class Mammalia.',
  base: '',
  canonical: 'taxonomy.html',
  ogImage: 'taxonomy.jpg',
  ogType: 'website',
  jsonld: {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': SITE + '/taxonomy#page',
    url: SITE + '/taxonomy',
    name: 'Species and taxonomy',
    isPartOf: { '@id': SITE + '/#website' },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: data.species.length,
      itemListElement: data.species.map((s, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: SITE + '/species/' + s.slug,
        name: s.name
      }))
    }
  },
  body: `
<main>
  <section style="padding-top:140px;padding-bottom:clamp(40px,6vw,70px)">
    <div class="wrap">
      <p class="eyebrow">Index</p>
      <h1 class="display" style="font-size:clamp(2.2rem,5vw,4rem);margin:16px 0 22px">Species &amp; taxonomy</h1>
      <p class="lede">Accounts are added order by order. ${nWordCap} are complete; the rest of the class is in preparation. The class as a whole is counted on <a href="list-of-mammals.html">how many mammals there are</a>.</p>
    </div>
  </section>

  <section class="wrap" style="padding-bottom:clamp(40px,6vw,70px)">
    <form class="search" data-search-form data-base="" style="max-width:520px">
      <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><path d="M20 20l-4-4"></path></svg>
      <input type="search" data-filter placeholder="Filter by name, genus or order" aria-label="Filter species">
    </form>
  </section>

  <section class="wrap" style="padding-bottom:clamp(50px,7vw,90px)">
    <div class="side-title" style="margin-bottom:18px"><span data-count>${nAccounts}</span> accounts</div>
    <div class="related-grid two-up" style="margin-top:0">${speciesRows}
    </div>
    <p data-empty style="display:none;color:var(--dim);font-size:14px;padding:30px 0">No account matches that name yet.</p>
  </section>

  <section class="section" id="orders" style="border-top:1px solid var(--line)">
    <div class="wrap">
      <div class="section-head">
        <div>
          <p class="eyebrow">Classification</p>
          <h2 class="section-title">The 27 living orders.</h2>
        </div>
        <p>Mammalia is divided into 27 orders that still have living representatives. Rodentia alone holds roughly 40 per cent of all mammal species.</p>
      </div>
      <div class="orders">${data.orders.map((o) => `
        <div class="order-item" id="${o.latin.toLowerCase()}"><b>${o.latin}</b><span>${esc(o.common)}</span></div>`).join('')}
      </div>
    </div>
  </section>
</main>`
});

/* ---------------- species ---------------- */

function rangeMap(s, base) {
  if (!s.range.points || !s.range.points.length) return '';
  const dots = s.range.points.map((p) => {
    const x = ((p.lon + 180) * 2).toFixed(1);
    const y = ((90 - p.lat) * 2).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="20" opacity="0.10"/><circle cx="${x}" cy="${y}" r="10" opacity="0.22"/><circle cx="${x}" cy="${y}" r="3" opacity="1"/>`;
  }).join('');
  return `<figure class="range-map">
      <div class="map-wrap">
        <img src="${base}assets/img/world-land.svg" width="720" height="312" alt="Schematic world map marking recorded range regions" loading="lazy">
        <svg class="map-dots" viewBox="0 0 720 312" aria-hidden="true" fill="#d9b26a">${dots}</svg>
      </div>
      <figcaption>Schematic distribution. Land outlines show physical coastlines only; no political boundaries are drawn. Each marker indicates a region of recorded occurrence, not the exact limit of the range.</figcaption>
    </figure>`;
}

function speciesPage(s) {
  const color = IUCN_COLOR[s.iucn] || '#7E7A72';
  const url = `${SITE}/species/${s.slug}.html`;
  const updated = s.updated || '2026-12-02';
  const iucnRef = iucnData.species[s.slug];
  const iucnUrl = iucnRef && iucnRef.url ? iucnRef.url : null;
  const trend = iucnRef && iucnRef.trend;
  const trendMark =
    trend === 'Decreasing' ? '<span class="trend down" title="Population trend: decreasing">&#8595;</span>'
      : trend === 'Increasing' ? '<span class="trend up" title="Population trend: increasing">&#8593;</span>'
        : trend === 'Stable' ? '<span class="trend flat" title="Population trend: stable">&#8594;</span>'
          : '';
  const facts = s.facts.map((f) => {
    const hasSrc = typeof f.src === 'number' && Array.isArray(s.references) && s.references[f.src];
    const cite = hasSrc ? ` <a class="cite" href="#ref-${f.src}" title="See reference ${f.src + 1}">${f.src + 1}</a>` : '';
    return `<div class="fact"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}${cite}</dd></div>`;
  }).join('');
  const faq = buildFaq(s);
  const shareFacts = ['Body mass', 'Head-body length', 'Lifespan', 'Population']
    .map((l) => (s.facts || []).find((f) => f.label === l))
    .filter(Boolean)
    .slice(0, 3)
    .map((f) => ({ label: f.label, value: f.value }));
  const toc = s.sections.map((sec) => `<a href="#${sec.id}">${esc(sec.title)}</a>`).join('')
    + (s.similar ? `<a href="#similar">Similar species</a>` : '')
    + (faq.length ? `<a href="#questions">Questions</a>` : '')
    + (s.references ? `<a href="#references">References</a>` : '');

  const prose = s.sections.map((sec) => `
      <section id="${sec.id}">
        <h2>${esc(sec.title)}</h2>
        ${sec.paras.map((p) => `<p>${esc(p)}</p>`).join('')}
      </section>${sec.id === 'identification' ? sizeChart(s, '../') : ''}`).join('');

  const similar = s.similar ? `
      <section id="similar">
        <h2>${esc(s.similar.title)}</h2>
        <p>${esc(s.similar.intro)}</p>
        <table class="cmp">
          <thead><tr><th>Species</th><th>Key differences</th></tr></thead>
          <tbody>
            ${s.similar.rows.map((r) => `<tr><td><b>${esc(r.name)}</b><i>${esc(r.sci)}</i></td><td>${esc(r.key)}</td></tr>`).join('')}
          </tbody>
        </table>
      </section>` : '';

  const faqHtml = faq.length ? `
      <section id="questions">
        <h2>Questions</h2>
        <div class="faq">
          ${faq.map((f) => {
            const cites = (f.src || []).map((i) => `<a class="cite" href="#ref-${i}" title="See reference ${i + 1}">${i + 1}</a>`).join(' ');
            return `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}${cites ? ' ' + cites : ''}</p></details>`;
          }).join('\n          ')}
        </div>
      </section>` : '';

  const refs = s.references ? `
      <section id="references">
        <h2>References</h2>
        <ol class="refs">
          ${s.references.map((r, i) => `<li id="ref-${i}">${r.url ? `<a href="${r.url}" target="_blank" rel="noopener">${esc(r.text)}</a>` : esc(r.text)}</li>`).join('')}
        </ol>
        <p class="reviewed">Written and reviewed by the <a href="../about.html">${esc(AUTHOR.name)}</a>. Last updated ${fmtDate(updated)}. Figures on this page were checked against the sources above.</p>
      </section>` : '';

  const tags = s.range.countries.map((c) => `<span class="tag">${esc(c)}</span>`).join('');
  const related = s.related.map((slug) => {
    const r = data.species.find((x) => x.slug === slug);
    if (!r) return '';
    return `<a class="rel" href="${r.slug}.html">
        ${pic(r.card || r.hero, { alt: '', lazy: true, base: '../', sizes: '120px' })}
        <div><b>${esc(r.name)}</b><span>${esc(r.scientific)}</span></div>
      </a>`;
  }).join('');

  // 带链接的参考文献作为 citation 提交，是 E-E-A-T 里最便宜的一条实证
  const citedRefs = (s.references || []).filter((r) => r.url).map((r) => r.url);

  const jsonld = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': url + '#article',
        headline: `${s.name} (${s.scientific})`,
        description: s.summary,
        image: `${SITE}/assets/og/${s.slug}.jpg`,
        datePublished: updated,
        dateModified: updated,
        inLanguage: 'en',
        author: { '@type': 'Organization', name: AUTHOR.name, url: SITE + '/about.html' },
        publisher: { '@type': 'Organization', name: AUTHOR.name, url: SITE + '/about.html' },
        mainEntityOfPage: { '@type': 'WebPage', '@id': url },
        about: { '@id': url + '#taxon' },
        ...(citedRefs.length ? { citation: citedRefs } : {})
      },
      {
        '@type': 'Taxon',
        '@id': url + '#taxon',
        name: s.name,
        alternateName: s.scientific,
        parentTaxon: { '@type': 'Taxon', name: s.family },
        conservationStatus: s.iucnLabel,
        url
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
          { '@type': 'ListItem', position: 2, name: 'Species', item: SITE + '/taxonomy.html' },
          { '@type': 'ListItem', position: 3, name: s.order, item: `${SITE}/taxonomy.html#${s.order.toLowerCase()}` },
          { '@type': 'ListItem', position: 4, name: s.name, item: url }
        ]
      }
    ].concat(faq.length ? [{
      '@type': 'FAQPage',
      mainEntity: faq.map((f) => ({
        '@type': 'Question',
        name: f.q,
        acceptedAnswer: { '@type': 'Answer', text: f.a }
      }))
    }] : [])
  };

  const titleFull = `${s.name}: Facts, Habitat & Status | World Mammals`;
  const pageTitle = titleFull.length <= 65 ? titleFull : `${s.name}: Facts & Status | World Mammals`;

  return page({
    title: pageTitle,
    description: s.summary,
    base: '../',
    canonical: 'species/' + s.slug + '.html',
    ogImage: s.slug + '.jpg',
    ogType: 'article',
    ogAlt: s.heroAlt,
    preload: preloadTag(s.hero, '(max-width: 980px) 100vw, 55vw', '../'),
    jsonld,
    body: `
<main>
  <section class="species-hero">
    <div class="sh-text">
      <div class="sh-inner">
        <div class="crumbs"><a href="../index.html">World Mammals</a><i>/</i><a href="../taxonomy.html">Species</a><i>/</i><span>${esc(s.order)}</span></div>
        <h1>${esc(s.name)}</h1>
        <div class="sci-line">${esc(s.scientific)}<small>${esc(s.authority)}</small></div>
        <div class="iucn" style="color:${color};border-color:${color}">${s.iucn} &middot; ${s.iucnLabel}</div>
      </div>
    </div>
    <div class="sh-img" style="--pos: ${s.heroPos || '50% 45%'}">${pic(s.hero, { alt: s.heroAlt || s.name, base: '../', sizes: '(max-width: 980px) 100vw, 55vw', priority: true })}${s.heroCredit ? `<span class="hero-credit">${s.heroCredit}</span>` : ''}</div>
  </section>

  <div class="wrap">
    <div class="species-body">
      <aside class="side">
        <div class="side-block">
          <div class="side-title">At a glance</div>
          <dl>${facts}</dl>
        </div>
        <div class="side-block">
          <div class="side-title">Classification</div>
          <dl>
            <div class="fact"><dt>Order</dt><dd><a class="fact-link" href="../taxonomy.html#${s.order.toLowerCase()}">${esc(s.order)}</a></dd></div>
            <div class="fact"><dt>Family</dt><dd>${esc(s.family)}</dd></div>
            <div class="fact"><dt>Genus</dt><dd><i>${esc(s.genus)}</i></dd></div>
            <div class="fact"><dt>Red List</dt><dd>${iucnUrl ? `<a class="fact-link" href="${iucnUrl}" target="_blank" rel="noopener">${s.iucnLabel} (${s.iucnYear})</a>` : `${s.iucnLabel} (${s.iucnYear})`}${trendMark}</dd></div>
          </dl>
        </div>
        <div class="side-block toc">
          <div class="side-title">Contents</div>
          ${toc}
        </div>
      </aside>

      <article class="prose">
        <p style="font-size:1.35rem;line-height:1.5;color:var(--text);font-family:var(--serif);margin-bottom:clamp(34px,4vw,50px)">${esc(s.tagline)}</p>
        ${prose}
        ${similar}
        ${faqHtml}

        <div class="range-box">
          <p class="sub">Range</p>
          <h3>${esc(s.range.headline)}</h3>
          <div class="tags">${tags}</div>
          <p>${esc(s.range.note)}</p>
        </div>

        ${rangeMap(s, '../')}
        ${refs}
      </article>
    </div>
  </div>

  <section class="share-block" data-share
    data-name="${esc(s.name)}"
    data-sci="${esc(s.scientific)}"
    data-iucn="${s.iucn}"
    data-iucn-label="${esc(s.iucnLabel)}"
    data-img="../assets/img/${s.hero}"
    data-url="${url}"
    data-facts="${esc(JSON.stringify(shareFacts))}">
    <div class="wrap">
      <p class="eyebrow">Share</p>
      <h2 class="section-title" style="margin-top:10px">Take it with you</h2>
      <p class="share-note">Generate a card for this account, or send it straight to X and Pinterest.</p>
      <div class="share-actions">
        <button type="button" data-act="card">Download card</button>
        <button type="button" data-act="x">Share on X</button>
        <button type="button" data-act="pin">Pin it</button>
      </div>
    </div>
  </section>

  <section class="related">
    <div class="wrap">
      <p class="eyebrow">Continue</p>
      <h2 class="section-title" style="margin-top:10px">Related accounts</h2>
      <div class="related-grid">${related}</div>
      <p class="related-more"><a href="../taxonomy.html#${s.order.toLowerCase()}">All ${esc(s.order)} accounts &rarr;</a></p>
    </div>
  </section>
</main>
<script src="../assets/js/share-card.js"></script>`
  });
}

/* ---------------- static pages ---------------- */

// 表格：固定列宽（auto 布局会把窄列压到装不下内容），
// 每个单元格带 data-label，窄屏堆叠成卡片时用作小标题。
function mtx(headers, rows, widths) {
  const cols = widths
    ? '<colgroup>' + widths.map((w) => '<col style="width:' + w + '">').join('') + '</colgroup>'
    : '';
  const head = '<thead><tr>' + headers.map((h) => '<th>' + h + '</th>').join('') + '</tr></thead>';
  const body =
    '<tbody>' +
    rows
      .map(
        (r) =>
          '<tr>' +
          r.map((c, i) => '<td' + (i && headers.length > 2 ? ' data-label="' + headers[i] + '"' : '') + '>' + c + '</td>').join('') +
          '</tr>'
      )
      .join('\n') +
    '</tbody>';
  return '<div class="table-wrap"><table class="mtx">' + cols + head + body + '</table></div>';
}

const methodPage = page({
  title: 'Method — how a figure gets onto this site',
  description:
    'The five sources behind every account, the nine fields a figure may occupy, and the checks a number has to survive before the page is published.',
  base: '',
  canonical: 'method.html',
  ogImage: 'method.jpg',
  ogType: 'website',
  jsonld: {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': SITE + '/method#page',
    url: SITE + '/method',
    name: 'Method',
    isPartOf: { '@id': SITE + '/#website' },
    inLanguage: 'en'
  },
  body: `
<main>
  <section style="padding:150px 0 60px">
    <div class="wrap">
      <div style="max-width:760px;margin:0 auto">
        <p class="eyebrow">Method</p>
        <h1 class="display" style="font-size:clamp(2rem,4vw,3.2rem);margin:16px 0 20px">How a number gets onto this site.</h1>
        <p class="lede">Every figure in every account passes the same sequence: one of five sources, one of nine fields, one citation, and a set of automated checks that stop the build if any part fails.</p>
      </div>
    </div>
  </section>

  <section style="padding-bottom:110px">
    <div class="wrap">
      <div class="prose" style="max-width:760px;margin:0 auto">

        <h2>The short version</h2>
        <p>This site compiles rather than observes. Taxonomy comes from the Mammal Diversity Database, conservation status and national distribution from the IUCN Red List, and life-history measurements from PanTHERIA. Nothing is added from memory, from a search result, or from a secondary summary. Where a source is silent, the page is silent.</p>

        <h2 style="margin-top:52px">The five sources</h2>
        ${mtx(
          ['Source', 'What it supplies', 'Licence'],
          [
            ['Mammal Diversity Database v2.5', 'Order, family, genus, the species count, subspecies', 'CC BY 4.0'],
            ['IUCN Red List', 'Category and criteria, assessment date, countries of occurrence, mature individuals, population trend, elevation band', 'IUCN terms of use'],
            ['PanTHERIA', 'Body mass, head-body length, gestation, litter size, weaning age, age at first birth, home range, maximum longevity, activity cycle', 'Open access'],
            ['Natural Earth', 'Coastlines for the distribution basemap', 'Public domain'],
            ['Crossref', 'DOI resolution, used to confirm that a cited paper exists', 'Free API']
          ],
          ['27%', '51%', '22%']
        )}
        <p style="margin-top:22px">An account that cites anything outside this list does not ship. The list is short on purpose: a source added for convenience is a source that will eventually be trusted for something it never measured.</p>

        <h2 style="margin-top:52px">The nine fields</h2>
        <p>Only nine measurements may appear in the data block at the head of an account. The build rejects any other label, and the error message lists what is allowed.</p>
        ${mtx(
          ['Field', 'Source', 'What the page may say'],
          [
            ['Body mass', 'PanTHERIA', 'A mean, or a range when the source publishes one'],
            ['Head-body length', 'PanTHERIA', 'A mean'],
            ['Gestation', 'PanTHERIA', 'Days, with a note where implantation is delayed'],
            ['Litter size', 'PanTHERIA', 'Typical count'],
            ['Age at first birth', 'PanTHERIA', 'Days or years, as the source records it'],
            ['Home range', 'PanTHERIA', 'Square kilometres'],
            ['Lifespan', 'PanTHERIA', 'Maximum recorded, in years'],
            ['Elevation', 'IUCN', 'Metres above sea level'],
            ['Population', 'IUCN', 'Mature individuals, with the assessment year']
          ],
          ['26%', '16%', '58%']
        )}
        <p style="margin-top:22px">PanTHERIA reports means. Where it does, the page writes <em>about</em> and leaves it there rather than inventing a spread around the mean. A range appears only where the source publishes a range.</p>

        <h2 style="margin-top:52px">What a figure has to survive</h2>
        <p>Five conditions, applied to every number:</p>
        <ol style="margin-top:18px;padding-left:22px;color:var(--text-soft);line-height:1.78">
          <li style="margin-bottom:10px">It exists in one of the five sources.</li>
          <li style="margin-bottom:10px">It carries a citation pointing at a reference printed on the same page.</li>
          <li style="margin-bottom:10px">That reference resolves: a DOI confirmed against Crossref, or a link that returns the paper.</li>
          <li style="margin-bottom:10px">It agrees with the prose. Every number in the body and in the questions below the article is traced back to the data block; a figure that appears in the text but not in the data fails the build.</li>
          <li>It agrees with the source statement. A source the site does not display is not claimed as a source.</li>
        </ol>

        <h2 style="margin-top:52px">When two sources disagree</h2>
        <p>Disagreement is recorded rather than resolved in silence. Three cases are live on the site now.</p>
        <p><b>Countries of occurrence.</b> For the African bush elephant the assessment lists 22 countries with resident populations and the database lists 34. The account counts 23, adding Eswatini where the species was reintroduced. The remaining eleven are mostly West African, and the assessment does not treat them as holding resident animals: Burkina Faso appears as passage only, and the rest are absent from its resident list. For the tiger it is 10 against 11 — the assessment puts Laos in its extinct list, the database still counts the country. For the chimpanzee it is 21 against 20, with Angola listed as extant in the assessment and missing from the database altogether. The pages follow the assessment, because it is the authority on status and range, and the divergence stays in the project record.</p>
        <p><b>Gestation in the polar bear.</b> PanTHERIA records 64.66 days, which is active gestation. The page gives eight months, which is the interval from mating to birth once delayed implantation is counted. Both figures describe the same animal at different points in the process. The build carries an explicit exception for this pair so the difference is not reported as an error every time it runs.</p>
        <p><b>Taxonomy.</b> Where taxonomists disagree, the site follows one authority, states which version, and does not average the two.</p>

        <h2 style="margin-top:52px">What runs before a page is published</h2>
        <p>The build renders every page in memory, runs four families of checks against that output, and writes nothing to disk unless all of them pass. A failure leaves the previous version live instead of publishing a partial one.</p>
        ${mtx(
          ['Check', 'What it looks for'],
          [
            ['Data', 'Field names outside the nine, citations pointing past the end of a reference list, coordinates outside the map, placeholder text'],
            ['Content', 'Summary and body contradicting each other; a sentence that would still be true with the species name swapped out; numbers in the prose with no home in the data; seven classes of writing tic, including subjective adjectives, stock phrases and vague time references'],
            ['Search', 'Duplicate titles or descriptions, more than one H1, a canonical that does not match the page, missing alt text or image dimensions, links that 404, a sitemap that disagrees with the pages'],
            ['Source freshness', 'An IUCN snapshot older than 180 days raises a warning; older than 365 days stops the build']
          ],
          ['20%', '80%']
        )}
        <p style="margin-top:22px">Separately, the recorded figures are compared against PanTHERIA and the database on every run. A measurement that falls outside the published range by more than five per cent is reported, and either the page or the exception list has to change.</p>

        <h2 style="margin-top:52px">What this method cannot do</h2>
        <p>It cannot observe. Nobody here has watched a snow leopard cross a ridge in the Tien Shan. The site reports what institutions measured, and it is worth being plain about the difference between that and field experience.</p>
        <p>It cannot adjudicate taxonomy. Where specialists disagree, one authority is followed and named; the disagreement is not settled here.</p>
        <p>It cannot replace review by a specialist. The checks catch arithmetic, citation and consistency errors. They do not catch a plausible reading of a paper that happens to be wrong.</p>
        <p>And it cannot make a figure more certain than its source. A number with a wide confidence interval in PanTHERIA arrives here with the same interval.</p>

        <h2 style="margin-top:52px">Challenging a figure</h2>
        <p>If a number on this site is wrong, the fastest correction is a message naming the page and the source that contradicts it. Corrections that arrive with a citation are applied and the review date on the page changes. Corrections without one are checked against the five sources first. The address is on the <a href="about.html" style="border-bottom:1px solid var(--gold);color:var(--gold)">about page</a>, and the same route applies to <a href="taxonomy.html" style="border-bottom:1px solid var(--gold);color:var(--gold)">any account on the site</a>.</p>

      </div>
    </div>
  </section>
</main>`
});

const notFound = page({
  title: 'Page not found — World Mammals',
  description: 'The page you were looking for does not exist. Browse the species index instead.',
  base: '',
  canonical: null,
  noindex: true,
  body: `
<main>
  <section style="min-height:70vh;display:flex;align-items:center;padding:140px 0 80px">
    <div class="wrap" style="width:100%">
      <p class="eyebrow">404</p>
      <h1 class="display" style="font-size:clamp(2.2rem,5vw,4rem);margin:16px 0 20px">This page has moved on.</h1>
      <p class="lede">The species you were looking for may not be described yet, or the address may be wrong.</p>
      <p style="margin-top:32px"><a href="taxonomy.html" style="border-bottom:1px solid var(--gold);padding-bottom:2px;color:var(--gold)">Browse all accounts</a></p>
    </div>
  </section>
</main>`
});

const about = page({
  title: 'About — World Mammals',
  description: 'World Mammals is an independent reference project on the class Mammalia: how the accounts are built, where the data comes from, and how to report an error.',
  base: '',
  canonical: 'about.html',
  ogImage: 'about.jpg',
  ogType: 'website',
  jsonld: {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: AUTHOR.name,
    url: SITE + '/about.html',
    email: AUTHOR.email,
    description: 'An independent reference project covering the class Mammalia.',
    parentOrganization: { '@type': 'Organization', name: 'World Mammals', url: SITE + '/' }
  },
  body: `
<main>
  <section style="padding:150px 0 110px">
    <div class="wrap">
      <div style="max-width:720px;margin:0 auto">
        <p class="eyebrow">About</p>
        <h1 class="display" style="font-size:clamp(2rem,4vw,3.2rem);margin:16px 0 20px">An independent reference to the class Mammalia.</h1>
        <p class="lede">Every living species, one account at a time — and a record of where each one still survives.</p>

        <div class="prose" style="margin-top:clamp(42px,6vw,68px)">
          <h2>What this is</h2>
          <p>World Mammals is not an encyclopedia in the traditional sense. Each account is built around three questions: what the animal is, where it still lives, and how much room is left. The first is well served elsewhere. The second and third are where most references stop short — a description tells you what an animal is, a map tells you whether it is still there.</p>

          <h2 style="margin-top:48px">How accounts are built</h2>
          <p>Taxonomy and the species count follow the Mammal Diversity Database v2.5 (CC BY 4.0), which currently recognises ${TOTAL_SPECIES_TXT} species. Conservation status and national distribution come from the IUCN Red List, captured at the date shown on each page. Life-history figures — body mass, length, gestation, litter size, home range — are drawn from PanTHERIA (Jones et al. 2009) and checked against the literature cited at the foot of every account. The distribution basemap is Natural Earth, which is in the public domain.</p>
          <p>Every number in the sidebar carries a citation. Where a figure is uncertain, the page gives a range and says so, rather than rounding it into false precision. Where two sources disagree, the page says that too.</p>
          <p>The full sequence — the five sources, the nine fields a figure may occupy, and the checks it has to survive before publication — is set out in the <a href="method.html" style="border-bottom:1px solid var(--gold);color:var(--gold)">method</a>.</p>

          <h2 style="margin-top:48px">What is not here yet</h2>
          <p>${nWordCap} accounts are complete. The remaining ${(TOTAL_SPECIES - nAccounts).toLocaleString('en-US')} species are in preparation, and the template will not be extended to them until it has been tested against search results for the first ${nWord}.</p>

          <h2 style="margin-top:48px">Corrections</h2>
          <p>If a figure on this site is wrong, we want to know. Write to <!--email_off--><a href="mailto:${esc(AUTHOR.email)}">${esc(AUTHOR.email)}</a><!--/email_off--> with the page and the source that contradicts it.</p>

          <h2 style="margin-top:48px">Photography</h2>
          <p>Photographs come from Pexels, except one used under CC BY-SA 4.0 from Wikimedia Commons. The size comparison illustrations were generated for this site and are drawn to scale against a 1.75 m adult human.</p>
        </div>
      </div>
    </div>
  </section>
</main>`
});

const privacy = page({
  title: 'Privacy — World Mammals',
  description: 'How worldmammals.com handles data: cookies, server logs, third-party services and advertising.',
  base: '',
  canonical: 'privacy.html',
  ogImage: 'privacy.jpg',
  ogType: 'website',
  jsonld: {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': SITE + '/privacy#page',
    url: SITE + '/privacy',
    name: 'Privacy — World Mammals',
    isPartOf: { '@id': SITE + '/#website' },
    inLanguage: 'en'
  },
  body: `
<main>
  <section style="padding-top:150px;padding-bottom:50px">
    <div class="wrap">
      <p class="eyebrow">Legal</p>
      <h1 class="display" style="font-size:clamp(2rem,4vw,3.2rem);margin:16px 0 20px">Privacy</h1>
      <p class="lede">Last updated 2 December 2026.</p>
    </div>
  </section>
  <section style="padding-bottom:100px">
    <div class="wrap">
      <div class="prose" style="max-width:66ch">
      <p>This site does not set cookies, does not run analytics, and does not ask you for personal information. There is no account system and no contact form.</p>
      <p style="margin-top:20px">Because nothing is stored on your device and no identifier is created, there is no consent banner. There is nothing to consent to.</p>
      <h2 style="margin-top:44px">Server logs</h2>
      <p>This site is served by Cloudflare, which records standard access logs: IP address, browser type, the page requested and the response status. Cloudflare retains these briefly for security and abuse prevention. We do not combine them with any other data and do not build profiles from them.</p>
      <h2 style="margin-top:44px">Third parties</h2>
      <p>Photographs are hosted on this site. They come from Pexels, or in one case Wikimedia Commons under CC BY-SA 4.0, and the credit is shown on the account. Links in reference lists point to publishers and to the IUCN Red List; those sites have their own privacy policies. We do not embed tracking pixels or third-party scripts.</p>
      <p style="margin-top:20px">Cloudflare may set a short-lived security cookie when it needs to tell a browser apart from an automated client. That cookie is used only for that check — not for advertising, analytics or profiling.</p>
      <h2 style="margin-top:44px">Advertising</h2>
      <p>This site currently carries no advertising. If advertising is introduced, this page will be updated before any ad code is deployed, and the change will be described here.</p>
      <h2 style="margin-top:44px">Contact</h2>
      <p>Questions about this policy can be sent to <!--email_off--><a href="mailto:${esc(AUTHOR.email)}">${esc(AUTHOR.email)}</a><!--/email_off-->.</p>
      </div>
    </div>
  </section>
</main>`
});

/* ---------------- write ---------------- */

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function listRel(dir, prefix) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + '/' + entry.name;
    if (entry.isDirectory()) out = out.concat(listRel(path.join(dir, entry.name), rel));
    else out.push(rel);
  }
  return out;
}

function cleanDir(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      cleanDir(p);
      fs.rmdirSync(p);
    } else {
      fs.unlinkSync(p);
    }
  }
}

// 把 .html 后缀从所有对外 URL 里去掉。
// Cloudflare Pages 对 /x.html 一律 308 到 /x，站内链接和 canonical 若带后缀
// 会多一跳，且 canonical 指向重定向会被 Google 忽略。
function prettyUrls(html) {
  return html
    // index.html → 所在目录
    .replace(/href="([^"]*?)index\.html"/g, (m, p) => `href="${p || './'}"`)
    // 相对与绝对链接、og:url、data-url
    .replace(/\b(href|content)="([^"]*?)\.html"/g, (m, a, p) => `${a}="${p}"`)
    .replace(/\b(href|content)="([^"]*?)\.html#/g, (m, a, p) => `${a}="${p}#`)
    // JSON-LD 里的绝对 URL
    .replace(/"https:\/\/worldmammals\.com\/([^"]*?)\.html"/g, (m, p) => `"https://worldmammals.com/${p}"`);
}


/* ---------------- list of mammals (overview) ---------------- */

// 计数来自 data/order-counts.json，由 tools/build_order_counts.py 从 MDD CSV 生成。
// 不在模板里写死数字：MDD 升级后重跑脚本，页面自动跟着变。
const classCounts = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'order-counts.json'), 'utf8'));
const totalSpecies = classCounts.total;
const fmtNum = (n) => n.toLocaleString('en-US');
const pctOf = (n) => ((n / totalSpecies) * 100).toFixed(1);
const orderRows = data.orders
  .map((o) => Object.assign({}, o, { count: classCounts.orders[o.latin] || 0 }))
  .sort((a, b) => b.count - a.count);
const topTwo = orderRows[0].count + orderRows[1].count;
const threatened = classCounts.status.CR + classCounts.status.EN + classCounts.status.VU;
const tinyOrders = orderRows.filter((o) => o.count <= 5);
const accountsIn = (latin) => data.species.filter((x) => x.order === latin);

const orderTable = mtx(
  ['Order', 'What it contains', 'Species', 'Share', 'On this site'],
  orderRows.map((o) => {
    const acc = accountsIn(o.latin);
    return [
      '<b>' + esc(o.latin) + '</b>',
      esc(classCounts.examples[o.latin] || o.common),
      fmtNum(o.count),
      pctOf(o.count) + '%',
      acc.length
        ? acc.map((x) => '<a href="species/' + x.slug + '.html">' + esc(x.name) + '</a>').join(', ')
        : '—'
    ];
  }),
  ['17%', '37%', '10%', '10%', '26%']
);

const listOfMammals = page({
  title: 'How many mammals are there? 6,904 species in 27 orders',
  description:
    'The class Mammalia holds 6,904 species in 27 orders. How the orders compare, how many are threatened, and what the total leaves out.',
  base: '',
  canonical: 'list-of-mammals.html',
  ogImage: 'taxonomy.jpg',
  ogType: 'article',
  jsonld: {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': SITE + '/list-of-mammals#page',
        url: SITE + '/list-of-mammals',
        name: 'How many mammals are there?',
        isPartOf: { '@id': SITE + '/#website' },
        inLanguage: 'en'
      },
      {
        '@type': 'FAQPage',
        '@id': SITE + '/list-of-mammals#faq',
        mainEntity: [
          {
            '@type': 'Question',
            name: 'How many species of mammals are there?',
            acceptedAnswer: {
              '@type': 'Answer',
              text:
                'The Mammal Diversity Database v2.5 lists ' + fmtNum(totalSpecies) + ' species in 27 orders. That figure includes ' + classCounts.status.EX + ' species marked extinct, so the number still living is slightly smaller.'
            }
          },
          {
            '@type': 'Question',
            name: 'How many orders of mammals are there?',
            acceptedAnswer: {
              '@type': 'Answer',
              text:
                '27, from Rodentia with ' + fmtNum(orderRows[0].count) + ' species to Tubulidentata with one.'
            }
          },
          {
            '@type': 'Question',
            name: 'What is the largest order of mammals?',
            acceptedAnswer: {
              '@type': 'Answer',
              text:
                'Rodentia, with ' + fmtNum(orderRows[0].count) + ' species — about ' + pctOf(orderRows[0].count) + ' per cent of the class.'
            }
          },
          {
            '@type': 'Question',
            name: 'How many mammals are threatened?',
            acceptedAnswer: {
              '@type': 'Answer',
              text:
                'The status column in the database marks ' + fmtNum(threatened) + ' species as Critically Endangered, Endangered or Vulnerable. A further ' + fmtNum(classCounts.status.NE) + ' have not been assessed.'
            }
          }
        ]
      }
    ]
  },
  body: `
<main>
  <section style="padding:150px 0 30px">
    <div class="wrap">
      <div style="max-width:780px;margin:0 auto">
        <p class="eyebrow">The class</p>
        <h1 class="display" style="font-size:clamp(2rem,4.6vw,3.4rem);margin:16px 0 20px">How many mammals are there?</h1>
        <p class="lede">${fmtNum(totalSpecies)} species in 27 orders, counted from the Mammal Diversity Database v2.5. ${classCounts.status.EX} of those are marked extinct, so the number still living is smaller than the headline figure.</p>
      </div>
      <div class="stat-row">
        <div><b>${fmtNum(totalSpecies)}</b><span>species</span></div>
        <div><b>27</b><span>orders</span></div>
        <div><b>${fmtNum(orderRows[0].count)}</b><span>in Rodentia</span></div>
        <div><b>${fmtNum(classCounts.status.EX)}</b><span>marked extinct</span></div>
      </div>
    </div>
  </section>

  <section style="padding:20px 0 50px">
    <div class="wrap">
      <div style="max-width:780px;margin:0 auto">
        <h2 class="section-title" style="font-size:clamp(1.4rem,2.6vw,2rem);margin:0 0 14px">Two orders are most of the class</h2>
        <p>Rodentia holds ${fmtNum(orderRows[0].count)} species and Chiroptera ${fmtNum(orderRows[1].count)}. Together they are ${fmtNum(topTwo)} species, or ${pctOf(topTwo)} per cent of every mammal alive. If you picked a mammal at random, the odds are better than even that it would be a rodent or a bat.</p>
        <p>The imbalance matters when the class is discussed as a single thing. A figure for "mammals" is dominated by two orders of small animals, while the orders that attract most attention — elephants, rhinoceroses, the big cats — hold a few hundred species between them.</p>
      </div>
    </div>
  </section>

  <section style="padding:0 0 50px">
    <div class="wrap">
      <div class="section-head" style="max-width:none">
        <div>
          <p class="eyebrow">Classification</p>
          <h2 class="section-title">The 27 orders, by size</h2>
        </div>
        <p>Counts are from the Mammal Diversity Database v2.5 and include species marked extinct. The last column links to the accounts published on this site.</p>
      </div>
      ${orderTable}
    </div>
  </section>

  <section style="padding:0 0 50px">
    <div class="wrap">
      <div style="max-width:780px;margin:0 auto">
        <h2 class="section-title" style="font-size:clamp(1.4rem,2.6vw,2rem);margin:0 0 14px">The thin end</h2>
        <p>${tinyOrders.length} orders hold five species or fewer. Tubulidentata is a single animal — the aardvark — and Dermoptera, Microbiotheria and Notoryctemorphia hold two each. Proboscidea, the elephants, holds three.</p>
        <p>Small orders are not minor. They carry disproportionate evolutionary history: the aardvark is the last of a lineage that separated from other mammals tens of millions of years ago, and the platypus is the sole survivor of its family. Losing one species from an order of one ends a branch rather than trimming a twig.</p>
      </div>
    </div>
  </section>

  <section style="padding:0 0 50px">
    <div class="wrap">
      <div style="max-width:780px;margin:0 auto">
        <h2 class="section-title" style="font-size:clamp(1.4rem,2.6vw,2rem);margin:0 0 14px">What the figure leaves out</h2>
        <p>Three things. First, the count includes ${classCounts.status.EX} species marked extinct, mostly losses of the last few centuries, so "how many mammals are there" and "how many species does the database describe" are slightly different questions.</p>
        <p>Second, ${fmtNum(classCounts.status.NE)} species carry no assessment at all, and a further ${fmtNum(classCounts.status.DD)} are listed as data deficient. For roughly a quarter of the class, nobody can say whether the animal is in trouble.</p>
        <p>Third, the number moves. New species are described every year, and revisions split or merge existing ones — the giraffe became four species in one such revision, the African elephant two. Any total is a snapshot of a database version, which is why this page names the version it used.</p>
      </div>
    </div>
  </section>

  <section style="padding:0 0 50px">
    <div class="wrap">
      <div style="max-width:780px;margin:0 auto">
        <h2 class="section-title" style="font-size:clamp(1.4rem,2.6vw,2rem);margin:0 0 14px">Conservation across the class</h2>
        <p>${fmtNum(threatened)} species are marked Critically Endangered, Endangered or Vulnerable — about ${pctOf(threatened)} per cent of the class. The largest single category is not a threatened one: ${fmtNum(classCounts.status.LC)} species are listed as Least Concern.</p>
        <p>These counts come from the status column inside the database, which follows the IUCN Red List. They are a snapshot: the Red List is revised continuously, and the database catches up at its own pace. For any single species, the assessment page is the authority — which is why every account on this site cites the IUCN page it used rather than this table.</p>
      </div>
    </div>
  </section>

  <section style="padding:0 0 80px">
    <div class="wrap">
      <div style="max-width:780px;margin:0 auto">
        <h2 class="section-title" style="font-size:clamp(1.4rem,2.6vw,2rem);margin:0 0 14px">Where to go next</h2>
        <p>Every order in the table links to the accounts published so far. The <a href="taxonomy.html">species index</a> lists them all with their conservation status, and the <a href="method.html">method page</a> explains which sources a figure on this site can come from.</p>
      </div>
    </div>
  </section>
</main>`
});

const outputs = [
  { file: 'index.html', html: home },
  { file: 'taxonomy.html', html: taxonomy },
  { file: 'about.html', html: about },
  { file: '404.html', html: notFound },
  { file: 'privacy.html', html: privacy },
  { file: 'method.html', html: methodPage },
  { file: 'list-of-mammals.html', html: listOfMammals }
];
data.species.forEach((s) => {
  outputs.push({ file: 'species/' + s.slug + '.html', html: speciesPage(s) });
});

// 必须在闸门之前转换：闸门校验的应当是真正上线的那份 HTML
outputs.forEach((o) => {
  o.html = prettyUrls(o.html);
});

const today = new Date().toISOString().slice(0, 10);
const urls = ['', 'taxonomy', 'list-of-mammals', 'about', 'method', 'privacy'].concat(data.species.map((s) => 'species/' + s.slug));

const seo = checkSeo(outputs, {
  site: SITE,
  sitemapUrls: urls.map((u) => SITE + '/' + u),
  assetFiles: listRel(path.join(ROOT, 'public', 'assets'), 'assets')
});
const merged = {
  errors: seo.errors,
  warnings: check.warnings.concat(contentCheck.warnings, iucnCheck.warnings, seo.warnings)
};
report(merged);
if (merged.errors.length) {
  console.error('\n构建终止：SEO 校验未通过，未写入任何文件。');
  process.exit(1);
}

cleanDir(DIST);
fs.mkdirSync(path.join(DIST, 'species'), { recursive: true });
copyDir(path.join(ROOT, 'public', 'assets'), path.join(DIST, 'assets'));
// Cloudflare Pages 的 _headers 必须是产物根目录下的文件，不会对外提供
['_headers', '_redirects'].forEach((f) => {
  const src = path.join(ROOT, 'public', f);
  if (fs.existsSync(src)) fs.copyFileSync(src, path.join(DIST, f));
});
outputs.forEach((o) => fs.writeFileSync(path.join(DIST, o.file), o.html));

// lastmod 必须是内容真实的修改日期。全部写成构建当天，Google 会判定不可靠并整体忽略。
// 物种页用各自的 updated；首页/分类/关于都由物种数据生成，取最新物种的日期。
const SPECIES_UPDATED = data.species.map((s) => s.updated).filter(Boolean).sort().pop() || today;
const PAGE_UPDATED = { method: '2026-12-03', privacy: '2026-12-02', 'list-of-mammals': '2026-12-12' };

function lastmodFor(u) {
  if (u.startsWith('species/')) {
    const s = data.species.find((x) => x.slug === u.slice('species/'.length));
    return (s && s.updated) || SPECIES_UPDATED;
  }
  return PAGE_UPDATED[u] || SPECIES_UPDATED;
}

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}/${u}</loc><lastmod>${lastmodFor(u)}</lastmod><priority>${u === '' ? '1.0' : '0.8'}</priority></url>`).join('\n')}
</urlset>`;

fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);

// robots.txt：默认全站开放，并显式声明对 AI 爬虫的意图。
// 检索类（把内容带进回答里）和训练类（进语料）都放行——这个站的价值在于被引用。
const AI_BOTS = [
  ['OAI-SearchBot', 'OpenAI 搜索索引'],
  ['ChatGPT-User', 'ChatGPT 用户实时抓取'],
  ['GPTBot', 'OpenAI 训练'],
  ['Claude-SearchBot', 'Anthropic 搜索'],
  ['Claude-User', 'Claude 用户实时抓取'],
  ['ClaudeBot', 'Anthropic 训练'],
  ['PerplexityBot', 'Perplexity 索引'],
  ['Google-Extended', 'Gemini 训练'],
  ['Applebot-Extended', 'Apple 训练'],
  ['CCBot', 'Common Crawl']
];
fs.writeFileSync(
  path.join(DIST, 'robots.txt'),
  `User-agent: *
Allow: /

# AI crawlers: the whole point of this site is to be read and cited.
${AI_BOTS.map(([ua, note]) => `# ${note}\nUser-agent: ${ua}\nAllow: /`).join('\n\n')}

Sitemap: ${SITE}/sitemap.xml
`
);

// llms.txt：给大模型的站点索引。不是正式标准，但成本极低，
// 而且比让模型去猜 sitemap 里的 URL 更省事。
const llms = `# ${data.site.name}

> ${data.site.description}

${data.site.name} is an independent reference project covering the class Mammalia. Taxonomy and the species count follow the Mammal Diversity Database v2.5 (CC BY 4.0). Conservation status, criteria and national distribution come from the IUCN Red List, captured at the date shown on each account. Life-history figures — body mass, head-body length, gestation, litter size, home range — come from PanTHERIA (Jones et al. 2009). The distribution basemap is Natural Earth (public domain).

Every figure on every account carries a citation. Where sources disagree, the account says so rather than picking one silently. Accounts were last reviewed on the dates shown on each page.

## Species accounts

${data.species
  .map(
    (s) =>
      `- [${s.name}](${SITE}/species/${s.slug}): *${s.scientific}* ${s.authority ? '(' + s.authority + ') ' : ''}— ${s.iucnLabel} (IUCN ${s.iucnYear}). ${s.summary}`
  )
  .join('\n')}

## Reference

- [Taxonomy](${SITE}/taxonomy): the 27 living orders of Mammalia and every account on the site.
- [How many mammals](${SITE}/list-of-mammals): species counts for all 27 orders, the class-wide conservation breakdown, and what the total leaves out.
- [About and sources](${SITE}/about): how accounts are built, what each source provides, and how to report an error.
- [Method](${SITE}/method): the five sources, the nine permitted fields, and the checks a figure must pass before publication.
- [Privacy](${SITE}/privacy): no cookies, no analytics, no third-party scripts.

## Optional

- [Sitemap](${SITE}/sitemap.xml): every indexable URL with a last-modified date.
`;
fs.writeFileSync(path.join(DIST, 'llms.txt'), llms);

console.log(`\nbuilt: ${outputs.length} pages`);

// 构建结束打印当前规模。文档（README / PROJECT-SUMMARY）里的这些数字是手写的，
// 加物种后容易忘改——照着这行抄就行。
{
  const wordCounts = data.species.map((s) =>
    (s.sections || []).reduce(
      (n, sec) => n + (sec.paras || []).reduce((m, p) => m + p.split(/\s+/).filter(Boolean).length, 0),
      0
    )
  );
  const avg = Math.round(wordCounts.reduce((a, b) => a + b, 0) / wordCounts.length);
  console.log(
    `规模：${data.species.length} 物种 / ${outputs.length} 页 / ${urls.length} 条可索引 URL / 平均 ${avg.toLocaleString('en-US')} 词`
  );
}
