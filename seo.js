const path = require('path');

const LIMITS = {
  titleMin: 15,
  titleMax: 65,
  descMin: 70,
  descMax: 165,
  similarMax: 0.55,
  keywordMax: 0.035
};

function one(html, re) {
  const m = html.match(re);
  return m ? m[1] : null;
}

function textOf(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wordsOf(text) {
  return text.toLowerCase().split(/[^a-z0-9']+/).filter((w) => w.length > 3);
}

function unescapeHtml(s) {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

// 站内链接（无扩展名）→ 磁盘上的文件名
function resolvePage(dir, clean) {
  const t = path.posix.normalize(path.posix.join(dir, clean));
  if (t === '.' || t === './' || t === '') return 'index.html';
  if (t.endsWith('/')) return t + 'index.html';
  if (/\.html$/i.test(t)) return t;
  return t + '.html';
}

// 文件名 → 线上对外 URL（无 .html，首页为根）
function prettyUrlOf(file) {
  if (file === 'index.html') return '';
  return file.replace(/\.html$/, '');
}

function checkSeo(pages, opts) {
  const site = (opts && opts.site) || '';
  const sitemapUrls = (opts && opts.sitemapUrls) || [];
  const assetFiles = (opts && opts.assetFiles) || [];
  const errors = [];
  const warnings = [];
  const err = (where, msg) => errors.push({ where, msg });
  const warn = (where, msg) => warnings.push({ where, msg });

  const files = new Set(pages.map((p) => p.file));
  const known = new Set([...files, ...assetFiles]);
  const titles = new Map();
  const descs = new Map();
  const indexable = [];

  pages.forEach((p) => {
    const at = p.file;
    const html = p.html;

    const title = one(html, /<title>([^<]*)<\/title>/);
    const desc = one(html, /<meta name="description" content="([^"]*)"/);
    const robots = one(html, /<meta name="robots" content="([^"]*)"/);
    const noindex = !!(robots && /noindex/i.test(robots));
    const canon = one(html, /<link rel="canonical" href="([^"]*)"/);

    if (!title) err(at, '缺少 <title>');
    else {
      const len = unescapeHtml(title).length;
      if (len < LIMITS.titleMin) warn(at, `title 过短（${len} 字符），建议 ≥${LIMITS.titleMin}`);
      else if (len > LIMITS.titleMax) warn(at, `title 过长（${len} 字符），搜索结果会被截断`);
    }

    if (title && !noindex) {
      if (titles.has(title)) err(at, `title 与 ${titles.get(title)} 重复`);
      else titles.set(title, at);
    }

    if (!desc) err(at, '缺少 meta description');
    else if (!noindex) {
      const dlen = unescapeHtml(desc).length;
      if (dlen < LIMITS.descMin) warn(at, `description 过短（${dlen} 字符），建议 ${LIMITS.descMin}–${LIMITS.descMax}`);
      else if (dlen > LIMITS.descMax) warn(at, `description 过长（${dlen} 字符），会被截断`);
      if (descs.has(desc)) err(at, `description 与 ${descs.get(desc)} 重复`);
      else descs.set(desc, at);
    }

    const h1Count = (html.match(/<h1[\s>]/g) || []).length;
    if (h1Count !== 1) err(at, `H1 数量为 ${h1Count}，必须恰好 1 个`);

    if (!noindex) {
      if (!canon) err(at, '缺少 canonical');
      else if (!/^https:\/\/[^\s]+$/.test(canon)) err(at, `canonical 必须是绝对 https URL：${canon}`);
      else if (canon !== site + '/' && canon.endsWith('/')) err(at, `canonical 结尾不应带斜杠：${canon}`);
      else {
        const expect = site + '/' + prettyUrlOf(at);
        if (canon !== expect) err(at, `canonical 与本页 URL 不一致：${canon}，应为 ${expect}`);
      }
      if (/\.html$/.test(canon || '')) err(at, `canonical 带 .html 后缀，线上会 308 重定向：${canon}`);
    }

    if (!/<html lang="[a-z]{2}(-[A-Za-z]+)?"/.test(html)) err(at, 'html 标签缺少合法的 lang 属性');
    if (!/<meta name="viewport"/.test(html)) err(at, '缺少 viewport meta');

    // 内联的布局属性会盖掉媒体查询。分类页曾因此把两列网格写死在手机上，撑破视口。
    const inlineLayout = html.match(/style="[^"]*grid-template-columns\s*:/);
    if (inlineLayout) {
      err(at, '内联样式里写了 grid-template-columns，会覆盖断点，手机上会横向溢出');
    }

    const ogImage = one(html, /property="og:image" content="([^"]*)"/);
    if (!ogImage) err(at, '缺少 og:image');
    else if (!/^https:\/\/[^\s]+$/.test(ogImage)) err(at, `og:image 必须是绝对 URL：${ogImage}`);
    else if (ogImage.startsWith(site + '/')) {
      const rel = ogImage.slice(site.length + 1);
      if (!known.has(rel)) err(at, `og:image 指向不存在的文件：${rel}`);
    }

    const ogW = one(html, /property="og:image:width" content="([^"]*)"/);
    const ogH = one(html, /property="og:image:height" content="([^"]*)"/);
    if (!ogW || !ogH) err(at, 'og:image 缺少 width/height，部分平台会延迟加载或裁错');
    else if (ogW !== '1200' || ogH !== '630') {
      warn(at, `og:image 尺寸 ${ogW}×${ogH}，卡片按 1200×630 出图`);
    }

    const twTitle = one(html, /name="twitter:title" content="([^"]*)"/);
    const twDesc = one(html, /name="twitter:description" content="([^"]*)"/);
    const twImg = one(html, /name="twitter:image" content="([^"]*)"/);
    if (!twTitle || !twDesc || !twImg) err(at, '缺少 twitter:title / description / image，X 只能回退到 og:*');

    const ld = one(html, /<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    if (ld) {
      try {
        JSON.parse(ld);
      } catch (e) {
        err(at, `JSON-LD 无法解析：${e.message}`);
      }
    }

    const imgs = html.match(/<img\b[^>]*>/g) || [];
    imgs.forEach((tag, i) => {
      if (!/\balt=/.test(tag)) err(at, `第 ${i + 1} 个 img 缺少 alt 属性（装饰图也应写 alt=""）`);
      if (!/\bwidth=/.test(tag) || !/\bheight=/.test(tag)) err(at, `第 ${i + 1} 个 img 缺少 width/height，会造成布局偏移`);
    });

    const hrefs = Array.from(html.matchAll(/(?:href|src)="([^"]+)"/g)).map((m) => m[1]);
    const external = /^(https?:|mailto:|tel:|data:|#|\/\/)/;
    const dir = path.posix.dirname(at);
    const pageLinks = [];

    hrefs.forEach((h) => {
      if (external.test(h)) return;
      const clean = h.split('#')[0].split('?')[0];
      if (!clean) return;

      if (/\.(css|js|svg|jpe?g|png|webp|xml|txt|ico|woff2?)$/i.test(clean)) {
        const target = path.posix.normalize(path.posix.join(dir, clean));
        if (!known.has(target)) err(at, `引用的资源不存在：${h}`);
        return;
      }

      // Cloudflare Pages 会把 /x.html 308 到 /x，带后缀的站内链接多一跳
      if (/\.html$/i.test(clean)) {
        err(at, `站内链接带 .html 后缀，线上会被 308 重定向：${h}`);
      }

      const target = resolvePage(dir, clean);
      pageLinks.push(h);
      if (!files.has(target)) err(at, `站内链接指向不存在的页面：${h}（解析为 ${target}）`);
    });

    if (pageLinks.length < 3) warn(at, `站内页面链接仅 ${pageLinks.length} 个，不利于爬虫发现页面`);

    if (!noindex) indexable.push({ file: at, html, title });
  });

  const sitemapSet = new Set(sitemapUrls);
  indexable.forEach((p) => {
    const expected = site + '/' + prettyUrlOf(p.file);
    if (!sitemapSet.has(expected)) err(p.file, `可索引页面未出现在 sitemap 中：${expected}`);
  });
  sitemapUrls.forEach((u) => {
    const rel = u.startsWith(site + '/') ? u.slice(site.length + 1) : u;
    const file = rel === '' ? 'index.html' : rel + '.html';
    if (!files.has(file)) err('sitemap.xml', `sitemap 中的 URL 没有对应文件：${u}`);
  });

  for (let i = 0; i < indexable.length; i++) {
    for (let j = i + 1; j < indexable.length; j++) {
      const a = wordsOf(textOf(indexable[i].html));
      const b = wordsOf(textOf(indexable[j].html));
      if (!a.length || !b.length) continue;
      const setA = new Set(a);
      const setB = new Set(b);
      let inter = 0;
      setA.forEach((w) => {
        if (setB.has(w)) inter++;
      });
      const union = setA.size + setB.size - inter;
      const sim = union ? inter / union : 0;
      if (sim > LIMITS.similarMax) {
        warn(
          `${indexable[i].file} ↔ ${indexable[j].file}`,
          `正文相似度 ${(sim * 100).toFixed(0)}%，超过 ${LIMITS.similarMax * 100}%，存在重复内容风险`
        );
      }
    }
  }

  return { errors, warnings };
}

module.exports = { checkSeo, LIMITS };
