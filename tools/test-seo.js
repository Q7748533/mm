const fs = require('fs');
const path = require('path');
const { checkSeo } = require('../seo');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const SITE = 'https://worldmammals.com';

function listRel(dir, prefix) {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + '/' + e.name;
    if (e.isDirectory()) out = out.concat(listRel(path.join(dir, e.name), rel));
    else out.push(rel);
  }
  return out;
}

const rootPages = fs.readdirSync(DIST).filter((f) => f.endsWith('.html'));
const pageFiles = rootPages.concat(
  fs.readdirSync(path.join(DIST, 'species')).map((f) => 'species/' + f)
);

const assetFiles = listRel(path.join(ROOT, 'public', 'assets'), 'assets');

const sitemapUrls = Array.from(
  fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)
).map((m) => m[1]);

function load() {
  return pageFiles.map((f) => ({ file: f, html: fs.readFileSync(path.join(DIST, f), 'utf8') }));
}

const run = (pages) => checkSeo(pages, { site: SITE, sitemapUrls, assetFiles });

const at = (p, file) => p.find((x) => x.file === file);
const sp = (p, i) => p.filter((x) => x.file.startsWith('species/'))[i];

const cases = [
  ['正常产物', (p) => p, false],
  ['title 重复', (p) => {
    const src = at(p, 'index.html').html.match(/<title>[^<]*<\/title>/)[0];
    at(p, 'taxonomy.html').html = at(p, 'taxonomy.html').html.replace(/<title>[^<]*<\/title>/, src);
    return p;
  }, true],
  ['删掉 description', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace(/<meta name="description"[^>]*>/, '');
    return p;
  }, true],
  ['description 重复', (p) => {
    const d = at(p, 'index.html').html.match(/<meta name="description" content="[^"]*"/)[0];
    at(p, 'taxonomy.html').html = at(p, 'taxonomy.html').html.replace(/<meta name="description" content="[^"]*"/, d);
    return p;
  }, true],
  ['两个 H1', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace('<h1 class="display">', '<h1 class="display">dup</h1><h1 class="display">');
    return p;
  }, true],
  ['图片缺 alt', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace(/alt="[^"]*"/, '');
    return p;
  }, true],
  ['图片缺 width', (p) => {
    const target = sp(p, 0);
    target.html = target.html.replace(/width="\d+" height="\d+"/, '');
    return p;
  }, true],
  ['内链指向不存在页面', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace('href="species/snow-leopard"', 'href="species/ghost"');
    return p;
  }, true],
  ['资源路径错误', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace('assets/css/main.css', 'assets/css/nope.css');
    return p;
  }, true],
  ['canonical 缺失', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace(/<link rel="canonical"[^>]*>/, '');
    return p;
  }, true],
  ['og:image 非绝对地址', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace(/property="og:image" content="[^"]*"/, 'property="og:image" content="hero-orca.jpg"');
    return p;
  }, true],
  ['从 sitemap 移除页面', (p) => p, true, { dropSitemap: 'species/orca' }],
  ['内联 grid-template-columns', (p) => {
    at(p, 'taxonomy.html').html = at(p, 'taxonomy.html').html.replace(
      'class="related-grid two-up"',
      'class="related-grid" style="grid-template-columns:repeat(2,1fr)"'
    );
    return p;
  }, true],
  ['og:image 指向不存在的文件', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace(
      /property="og:image" content="[^"]*"/,
      'property="og:image" content="https://worldmammals.com/assets/og/ghost.jpg"'
    );
    return p;
  }, true],
  ['缺 twitter:image', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace(/<meta name="twitter:image"[^>]*>/, '');
    return p;
  }, true],
  ['站内链接带 .html 后缀', (p) => {
    at(p, 'index.html').html = at(p, 'index.html').html.replace('href="species/snow-leopard"', 'href="species/snow-leopard.html"');
    return p;
  }, true],
  ['canonical 与本页 URL 不一致', (p) => {
    at(p, 'taxonomy.html').html = at(p, 'taxonomy.html').html.replace(
      /<link rel="canonical" href="[^"]*">/,
      '<link rel="canonical" href="https://worldmammals.com/about">'
    );
    return p;
  }, true],
  ['title 过长', (p) => {
    at(p, 'taxonomy.html').html = at(p, 'taxonomy.html').html.replace(/<title>[^<]*<\/title>/, '<title>' + 'A'.repeat(80) + '</title>');
    return p;
  }, false, { expectWarning: true }]
];

let pass = 0;
let fail = 0;

cases.forEach(([name, mutate, shouldFail, opt]) => {
  const pages = mutate(load());
  const options = Object.assign({ site: SITE, sitemapUrls, assetFiles }, {});
  if (opt && opt.dropSitemap) options.sitemapUrls = sitemapUrls.filter((u) => !u.endsWith(opt.dropSitemap));
  const res = checkSeo(pages, options);
  const blocked = res.errors.length > 0;
  const warned = res.warnings.length > 0;
  const ok = opt && opt.expectWarning ? warned : blocked === shouldFail;
  if (ok) pass++; else fail++;
  const detail = blocked ? res.errors[0].msg : warned ? '仅警告：' + res.warnings[0].msg : '—';
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  →  ${blocked ? '拦截' : '放行'}  ${detail}`);
});

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
