/**
 * 线上巡检：爬一遍已部署的站点，检查真实响应。
 *
 * 本地闸门（validate / seo / content）校验的是构建产物，
 * 校验不了重定向、缓存头、og:image 是否真的能抓、站内链接是否真的通。
 *
 * 用法：node tools/audit-live.js [baseUrl]
 * 默认 https://worldmammals.com
 */

const BASE = (process.argv[2] || 'https://worldmammals.com').replace(/\/$/, '');

const errors = [];
const warnings = [];
const ok = [];

const err = (where, msg) => errors.push({ where, msg });
const warn = (where, msg) => warnings.push({ where, msg });

async function get(url, opts) {
  const res = await fetch(url, Object.assign({ redirect: 'manual' }, opts || {}));
  const buf = await res.arrayBuffer();
  return {
    status: res.status,
    headers: res.headers,
    text: new TextDecoder().decode(buf),
    bytes: buf.byteLength,
    location: res.headers.get('location')
  };
}

function one(html, re) {
  const m = html.match(re);
  return m ? m[1] : null;
}

async function main() {
  console.log(`巡检目标：${BASE}\n`);

  // ---- 1. sitemap ----
  const sm = await get(`${BASE}/sitemap.xml`);
  if (sm.status !== 200) {
    err('sitemap.xml', `HTTP ${sm.status}`);
    report();
    return;
  }
  const urls = Array.from(sm.text.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1]);
  console.log(`sitemap: ${urls.length} 条 URL`);
  if (!urls.length) err('sitemap.xml', '没有解析出任何 URL');

  // ---- 2. 逐页检查 ----
  const seenLinks = new Set();
  const ogImages = new Set();

  for (const url of urls) {
    const path = url.replace(BASE, '') || '/';
    let r;
    try {
      r = await get(url);
    } catch (e) {
      err(path, `请求失败：${e.message}`);
      continue;
    }
    if (r.status !== 200) {
      err(path, `HTTP ${r.status}（应为 200，不能是重定向）`);
      continue;
    }
    const html = r.text;

    const title = one(html, /<title>([^<]*)<\/title>/);
    const canon = one(html, /<link rel="canonical" href="([^"]*)"/);
    const h1 = (html.match(/<h1[\s>]/g) || []).length;
    const desc = one(html, /<meta name="description" content="([^"]*)"/);
    const og = one(html, /property="og:image" content="([^"]*)"/);
    const robots = one(html, /<meta name="robots" content="([^"]*)"/);

    if (!title) err(path, '缺 title');
    if (!desc) err(path, '缺 description');
    if (h1 !== 1) err(path, `H1 数量 ${h1}`);
    if (robots && /noindex/.test(robots)) err(path, 'sitemap 里的页面标了 noindex');

    // canonical 必须就是自己
    if (canon !== url) err(path, `canonical 与 sitemap URL 不一致：${canon}`);

    // og:image 必须绝对地址
    if (!og) err(path, '缺 og:image');
    else if (!/^https:\/\//.test(og)) err(path, `og:image 不是绝对 https：${og}`);
    else ogImages.add(og);

    // JSON-LD 必须能解析
    const ldBlocks = Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g));
    if (!ldBlocks.length) warn(path, '没有 JSON-LD 结构化数据');
    ldBlocks.forEach((b, i) => {
      try {
        const obj = JSON.parse(b[1]);
        if (!obj['@context']) err(path, `第 ${i + 1} 段 JSON-LD 缺 @context`);
      } catch (e) {
        err(path, `第 ${i + 1} 段 JSON-LD 解析失败：${e.message}`);
      }
    });

    // 收集站内链接
    const hrefs = Array.from(html.matchAll(/href="([^"]+)"/g)).map((m) => m[1]);
    hrefs.forEach((h) => {
      if (/^(https?:|mailto:|tel:|data:|#|\/\/)/.test(h)) {
        // 绝对站内链接也要收
        if (h.startsWith(BASE)) seenLinks.add(h);
        return;
      }
      const clean = h.split('#')[0].split('?')[0];
      if (!clean) return;
      if (/\.(css|js|svg|jpe?g|png|webp|xml|txt|ico|woff2?)$/i.test(clean)) return;
      const abs = new URL(clean, url).href;
      seenLinks.add(abs.split('#')[0]);
    });

    const kb = Math.round(r.bytes / 1024);
    ok.push(`${path}  200  ${kb}KB`);
  }

  // ---- 3. 站内链接可达性 ----
  console.log(`站内链接：${seenLinks.size} 个待验证`);
  for (const link of seenLinks) {
    try {
      const r = await get(link, { method: 'GET' });
      if (r.status !== 200) err(link.replace(BASE, ''), `站内链接 HTTP ${r.status}`);
    } catch (e) {
      err(link.replace(BASE, ''), `站内链接请求失败：${e.message}`);
    }
  }

  // ---- 4. og:image 可达性 ----
  console.log(`og:image：${ogImages.size} 个待验证`);
  for (const img of ogImages) {
    try {
      const r = await get(img, { method: 'GET' });
      if (r.status !== 200) err(img, `og:image HTTP ${r.status}`);
      else if (!/^image\//.test(r.headers.get('content-type') || '')) {
        err(img, `og:image content-type 不是图片：${r.headers.get('content-type')}`);
      }
    } catch (e) {
      err(img, `og:image 请求失败：${e.message}`);
    }
  }

  // ---- 5. 关键资源与响应头 ----
  const must = [
    '/robots.txt',
    '/llms.txt',
    '/assets/css/main.css',
    '/assets/js/main.js',
    '/assets/js/share-card.js'
  ];
  for (const p of must) {
    const r = await get(BASE + p);
    if (r.status !== 200) err(p, `HTTP ${r.status}`);
  }

  // robots.txt 必须声明 sitemap，且不能误伤 AI 爬虫
  const rb = await get(`${BASE}/robots.txt`);
  if (rb.status === 200) {
    if (!/Sitemap:\s*https:/i.test(rb.text)) err('robots.txt', '缺 Sitemap 行');
    if (/User-agent:\s*\*\s*\nDisallow:\s*\/\s*$/im.test(rb.text)) {
      err('robots.txt', 'User-agent: * 下有 Disallow: /，全站被屏蔽');
    }
  }

  // llms.txt 必须列出每个物种页
  const ll = await get(`${BASE}/llms.txt`);
  if (ll.status === 200) {
    const speciesUrls = urls.filter((u) => u.includes('/species/'));
    const missing = speciesUrls.filter((u) => !ll.text.includes(u));
    if (missing.length) err('llms.txt', `漏了 ${missing.length} 个物种页：${missing[0]}`);
    if (ll.bytes < 200) err('llms.txt', `内容过短（${ll.bytes} 字节）`);
  }

  const css = await get(`${BASE}/assets/css/main.css`);
  if (!/max-age=[1-9]/.test(css.headers.get('cache-control') || '')) {
    warn('assets', `静态资源没有有效缓存：${css.headers.get('cache-control')}`);
  }

  // 分享卡片
  const cards = urls
    .filter((u) => u.includes('/species/'))
    .map((u) => `${BASE}/assets/share/${u.split('/').pop()}.jpg`);
  for (const c of cards) {
    const r = await get(c);
    if (r.status !== 200) err(c.replace(BASE, ''), `分享卡片 HTTP ${r.status}`);
  }

  // ---- 6. 404 ----
  const nf = await get(`${BASE}/this-page-does-not-exist-${Date.now()}`);
  if (nf.status !== 404) err('404', `不存在的路径返回 ${nf.status}，应为 404`);

  // ---- 7. 备用域名必须 301 回主域 ----
  // 两个域名同时 200 会把信号劈成两半，GSC 里表现为「备用网页」。
  // 这一条靠 Cloudflare 规则维持，规则被删或 DNS 改动都会静默回退。
  const host = new URL(BASE).host;
  const altHost = host.startsWith('www.') ? host.slice(4) : 'www.' + host;
  const altBase = `${new URL(BASE).protocol}//${altHost}`;
  for (const p of ['/', '/species/tiger']) {
    const r = await get(altBase + p);
    if (r.status === 200) {
      err('备用域名', `${altHost}${p} 返回 200，应 301 到 ${host}${p}——两个域名都在响应`);
    } else if (r.status >= 300 && r.status < 400) {
      const loc = (r.location || '').replace(/^https?:\/\//, '');
      if (loc !== host + p) {
        warn('备用域名', `${altHost}${p} 跳转到 ${r.location}，期望 ${host}${p}`);
      } else if (r.status !== 301) {
        warn('备用域名', `${altHost}${p} 用的是 ${r.status}，建议 301（永久）`);
      }
    } else {
      warn('备用域名', `${altHost}${p} 返回 ${r.status}`);
    }
  }

  report();
}

function report() {
  console.log('\n--- 页面 ---');
  ok.forEach((l) => console.log('  ' + l));

  if (warnings.length) {
    console.log(`\n--- 警告 ${warnings.length} ---`);
    warnings.forEach((w) => console.log(`  ${w.where}: ${w.msg}`));
  }
  if (errors.length) {
    console.log(`\n--- 错误 ${errors.length} ---`);
    errors.forEach((e) => console.log(`  ${e.where}: ${e.msg}`));
    process.exit(1);
  }
  console.log(`\n巡检通过：0 错误，${warnings.length} 警告。`);
}

main().catch((e) => {
  console.error('巡检异常：', e);
  process.exit(1);
});
