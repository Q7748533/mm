const fs = require('fs');
const path = require('path');

const SOURCES = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'sources.json'), 'utf8'));
const ALLOWED_FACTS = SOURCES.factFields || {};

const IUCN_CODES = ['EX', 'EW', 'CR', 'EN', 'VU', 'NT', 'LC', 'DD', 'NE'];
const MIN_WORDS_HARD = 600;
const MIN_WORDS_SOFT = 1000;
const MIN_REFS = 3;
const MIN_FACTS = 5;
const MIN_SECTIONS = 3;
const PLACEHOLDER = /(\bTODO\b|\bTBD\b|\bXXX\b|lorem ipsum|待补充|待定)/i;

function validate(data, opts) {
  const imgDir = (opts && opts.imgDir) || '';
  const errors = [];
  const warnings = [];
  const err = (where, msg) => errors.push({ where, msg });
  const warn = (where, msg) => warnings.push({ where, msg });

  if (!data || !Array.isArray(data.species) || !data.species.length) {
    err('root', 'species 数组为空');
    return { errors, warnings };
  }

  if (!Array.isArray(data.orders)) err('root', 'orders 缺失');
  else if (data.orders.length !== 27) warn('root', `orders 为 ${data.orders.length} 个，ASM MDD 现生目通常记作 27`);

  const slugs = new Set();

  data.species.forEach((s, i) => {
    const at = `species[${i}] ${s && s.slug ? s.slug : '(无 slug)'}`;
    if (!s || typeof s !== 'object') {
      err(at, '不是对象');
      return;
    }

    if (!s.slug) err(at, 'slug 缺失');
    else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.slug)) err(at, `slug 只能用小写字母、数字、连字符：${s.slug}`);
    else if (slugs.has(s.slug)) err(at, `slug 重复：${s.slug}`);
    else slugs.add(s.slug);

    ['name', 'scientific', 'authority', 'order', 'family', 'genus', 'tagline', 'summary'].forEach((k) => {
      if (!s[k] || !String(s[k]).trim()) err(at, `字段 ${k} 为空`);
    });

    if (!s.updated || !/^\d{4}-\d{2}-\d{2}$/.test(String(s.updated))) {
      err(at, `updated 缺失或格式错误（需 YYYY-MM-DD）：${JSON.stringify(s.updated)}`);
    }
    if (!s.heroAlt) warn(at, 'heroAlt 缺失，头图 alt 会退化成物种名，损失图片搜索流量');

    if (!IUCN_CODES.includes(s.iucn)) err(at, `iucn 必须是 ${IUCN_CODES.join('/')} 之一，当前为 ${JSON.stringify(s.iucn)}`);
    if (!Number.isInteger(s.iucnYear) || s.iucnYear < 1964 || s.iucnYear > new Date().getFullYear() + 1) {
      err(at, `iucnYear 非法：${s.iucnYear}`);
    }

    if (!s.hero) err(at, 'hero 头图缺失');
    ['hero', 'card'].forEach((k) => {
      if (!s[k]) return;
      if (!/\.(jpg|jpeg|png)$/i.test(s[k])) err(at, `${k} 必须是 .jpg/.png，WebP 由脚本自动生成：${s[k]}`);
      if (imgDir && !fs.existsSync(path.join(imgDir, s[k]))) err(at, `图片文件不存在：${s[k]}`);
    });

    if (!Array.isArray(s.facts) || s.facts.length < MIN_FACTS) {
      err(at, `facts 至少 ${MIN_FACTS} 条，当前 ${Array.isArray(s.facts) ? s.facts.length : 0}`);
    } else {
      s.facts.forEach((f, j) => {
        if (!f || !f.label || !f.value) err(at, `facts[${j}] 缺少 label 或 value`);
        if (f && f.label && !ALLOWED_FACTS[f.label]) {
          err(
            at,
            `facts[${j}] 字段「${f.label}」不在允许的数据源范围内。可用字段：${Object.keys(ALLOWED_FACTS).join(' / ')}`
          );
        }
        if (f && f.value && String(f.value).length > 40) warn(at, `facts[${j}].value 偏长（>40 字符），侧栏会换行`);
        if (f && f.src !== undefined && f.src !== null) {
          if (!Number.isInteger(f.src)) err(at, `facts[${j}].src 必须是整数（references 的索引）`);
          else if (!Array.isArray(s.references) || f.src < 0 || f.src >= s.references.length) {
            err(at, `facts[${j}].src=${f.src} 超出 references 范围（共 ${Array.isArray(s.references) ? s.references.length : 0} 条）`);
          }
        } else if (f && /\d/.test(String(f.value || ''))) {
          warn(at, `facts[${j}]「${f.label}」含数字但未标注 src，读者无法追溯`);
        }
      });
    }

    const r = s.range;
    if (!r) {
      err(at, 'range 缺失');
    } else {
      if (!r.headline) err(at, 'range.headline 为空');
      if (!Array.isArray(r.countries) || !r.countries.length) err(at, 'range.countries 至少 1 项');
      if (!r.note || r.note.length < 40) err(at, 'range.note 过短（<40 字符），不足以说明分布边界');
      if (!Array.isArray(r.points) || !r.points.length) err(at, 'range.points 至少 1 个坐标，否则不生成分布图');
      (r.points || []).forEach((p, j) => {
        if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number') err(at, `range.points[${j}] 缺少数值型 lat/lon`);
        else {
          if (p.lat < -90 || p.lat > 90) err(at, `range.points[${j}].lat 超出 -90..90`);
          if (p.lon < -180 || p.lon > 180) err(at, `range.points[${j}].lon 超出 -180..180`);
        }
      });
    }

    const ids = new Set();
    if (!Array.isArray(s.sections) || s.sections.length < MIN_SECTIONS) {
      err(at, `sections 至少 ${MIN_SECTIONS} 节，当前 ${Array.isArray(s.sections) ? s.sections.length : 0}`);
    } else {
      s.sections.forEach((sec, j) => {
        if (!sec || !sec.id) err(at, `sections[${j}].id 缺失`);
        else if (ids.has(sec.id)) err(at, `sections id 重复：${sec.id}`);
        else ids.add(sec.id);
        if (!sec || !sec.title) err(at, `sections[${j}].title 缺失`);
        if (!sec || !Array.isArray(sec.paras) || !sec.paras.length) {
          err(at, `sections[${j}].paras 为空`);
          return;
        }
        sec.paras.forEach((p, k) => {
          if (typeof p !== 'string' || p.trim().length < 60) err(at, `sections[${j}].paras[${k}] 过短（<60 字符）`);
          else if (PLACEHOLDER.test(p)) err(at, `sections[${j}].paras[${k}] 含占位符文本`);
        });
      });
    }

    const bodyText = (s.sections || []).map((x) => (x.paras || []).join(' ')).join(' ');
    const words = bodyText.split(/\s+/).filter(Boolean).length;
    if (words < MIN_WORDS_HARD) err(at, `正文仅 ${words} 词，低于硬性下限 ${MIN_WORDS_HARD}`);
    else if (words < MIN_WORDS_SOFT) warn(at, `正文 ${words} 词，建议 ≥${MIN_WORDS_SOFT} 以覆盖长尾查询`);

    if (!Array.isArray(s.references) || s.references.length < MIN_REFS) {
      err(at, `references 至少 ${MIN_REFS} 条，当前 ${Array.isArray(s.references) ? s.references.length : 0}。无可核查来源的页面不允许生成。`);
    } else {
      let withUrl = 0;
      s.references.forEach((ref, j) => {
        if (!ref || !ref.text || String(ref.text).trim().length < 20) err(at, `references[${j}].text 缺失或过短（<20 字符）`);
        if (ref && ref.url) {
          if (!/^https?:\/\/\S+$/.test(ref.url)) err(at, `references[${j}].url 不是合法 http(s) 链接：${ref.url}`);
          else withUrl++;
        }
      });
      if (withUrl === 0) err(at, 'references 全部没有可点击链接，读者无法直接核查');
      else if (withUrl < Math.ceil(s.references.length / 2)) warn(at, `references 仅 ${withUrl}/${s.references.length} 条带链接`);
    }

    if (s.similar) {
      if (!s.similar.title || !s.similar.intro) err(at, 'similar.title / similar.intro 缺失');
      if (!Array.isArray(s.similar.rows) || s.similar.rows.length < 2) err(at, 'similar.rows 至少 2 行');
      (s.similar.rows || []).forEach((row, j) => {
        if (!row || !row.name || !row.sci || !row.key) err(at, `similar.rows[${j}] 字段不全（需 name/sci/key）`);
        if (row && row.key && row.key.length < 30) warn(at, `similar.rows[${j}].key 偏短，区分度不足`);
      });
    } else {
      warn(at, '缺少 similar 对比表，会损失 "X vs Y" 类长尾词');
    }

    if (!Array.isArray(s.related) || !s.related.length) warn(at, 'related 为空，内链结构变弱');
    (s.related || []).forEach((slug, j) => {
      if (slug === s.slug) err(at, `related[${j}] 指向自己`);
    });
  });

  data.species.forEach((s) => {
    (s.related || []).forEach((slug) => {
      if (!slugs.has(slug)) err(`species ${s.slug}`, `related 指向不存在的物种：${slug}`);
    });
  });

  return { errors, warnings };
}

function report({ errors, warnings }, log) {
  const out = log || console.log;
  if (!warnings.length && !errors.length) return;
  if (warnings.length) {
    out(`\n警告 ${warnings.length} 条：`);
    warnings.forEach((w) => out(`  · [${w.where}] ${w.msg}`));
  }
  if (errors.length) {
    out(`\n构建被拦截，${errors.length} 个错误：`);
    errors.forEach((e) => out(`  · [${e.where}] ${e.msg}`));
  }
  out('');
}

module.exports = { validate, report };

if (require.main === module) {
  const ROOT = __dirname;
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'species.json'), 'utf8'));
  const res = validate(data, { imgDir: path.join(ROOT, 'public', 'assets', 'img') });
  report(res);
  if (res.errors.length) {
    console.log('\n校验未通过。');
    process.exit(1);
  }
  console.log(`\n校验通过：${data.species.length} 个物种，${res.warnings.length} 条警告。`);
}
