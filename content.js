const STOP = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'been', 'they', 'their',
  'which', 'when', 'where', 'into', 'than', 'then', 'also', 'more', 'most', 'some',
  'such', 'only', 'other', 'over', 'after', 'before', 'about', 'between', 'during',
  'because', 'while', 'these', 'those', 'there', 'would', 'could', 'should', 'being',
  'were', 'are', 'has', 'had', 'its', 'his', 'her', 'our', 'your', 'not', 'but', 'all',
  'any', 'can', 'one', 'two', 'three', 'very', 'much', 'many', 'well', 'just', 'like',
  'even', 'still', 'both', 'each', 'every', 'same', 'does', 'than', 'them', 'what'
]);

function words(text) {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 4 && !STOP.has(w));
}

function bodyOf(s) {
  return (s.sections || []).map((x) => (x.paras || []).join(' ')).join(' ');
}

function numbers(text) {
  return (String(text).match(/\d[\d,.]*/g) || [])
    .map((n) => n.replace(/,(?=\d{3}\b)/g, '').replace(/[,.]$/, ''))
    .filter((n) => n.length >= 2);
}

function checkSummary(s, err, warn) {
  const body = bodyOf(s).toLowerCase();
  const summary = String(s.summary || '');
  if (!summary) return;

  numbers(summary).forEach((n) => {
    if (!body.includes(n)) err(`摘要中的数字 ${n} 在正文里找不到`);
  });

  const kw = words(summary);
  if (kw.length >= 5) {
    const hit = kw.filter((w) => body.includes(w.slice(0, Math.max(5, w.length - 2)))).length;
    const ratio = hit / kw.length;
    if (ratio < 0.4) {
      warn(`摘要关键词仅 ${Math.round(ratio * 100)}% 出现在正文，可能摘要讲的和正文不是一回事`);
    }
  }
}

function checkPortability(s, warn) {
  const NUMWORD = /(^|\s)(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|half|third|quarter|twice|dozen|per cent|percent)(\s|$)/i;
  const text = bodyOf(s);
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter((x) => x.length > 50);
  if (sentences.length < 6) return;

  const entities = [];
  if (s.scientific) entities.push(s.scientific.toLowerCase());
  (s.range && s.range.countries ? s.range.countries : []).forEach((c) => entities.push(String(c).toLowerCase()));
  (s.facts || []).forEach((f) => numbers(f.value).forEach((n) => entities.push(n)));

  const portable = sentences.filter((sent) => {
    const low = sent.toLowerCase();
    if (/\d/.test(sent) || NUMWORD.test(sent)) return false;
    if (entities.some((e) => e.length > 3 && low.includes(e))) return false;
    const proper = sent
      .split(/\s+/)
      .slice(1)
      .some((w) => /^[A-Z][a-z]{2,}/.test(w));
    if (proper) return false;
    return true;
  });

  const ratio = portable.length / sentences.length;
  if (ratio > 0.6) {
    const sample = portable.slice().sort((a, b) => b.length - a.length)[0].slice(0, 90);
    warn(
      `可移植句 ${portable.length}/${sentences.length}（${Math.round(ratio * 100)}%）。这些句子没有数字、地名或专名，换个物种也成立。最长的一例：「${sample}」`
    );
  }
}

const fs = require('fs');
const path = require('path');
const { buildFaq } = require('./faq');

const IUCN_DATA = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'iucn.json'), 'utf8'));
  } catch (e) {
    return { species: {} };
  }
})();

const YEAR_MIN = 1700;
const YEAR_MAX = 2035;
const SMALL = 12;

function checkBodyNumbers(s, warn) {
  const text = bodyOf(s);
  if (!text) return;

  const poolParts = [
    ...(s.facts || []).map((f) => f.value),
    s.summary || '',
    s.diet || '',
    s.range ? s.range.headline : '',
    s.range ? s.range.note : '',
    ...(s.range && s.range.countries ? s.range.countries : []),
    ...(s.sections || []).flatMap((x) => (x.paras || []).filter(() => false)),
    ...((s.references || []).map((r) => r.text)),
    ...((s.references || []).flatMap((r) => r.supports || [])),
    String(s.iucnYear || '')
  ];

  const iucnRef = IUCN_DATA.species && IUCN_DATA.species[s.slug];
  if (iucnRef) {
    if (iucnRef.matureIndividuals) poolParts.push(String(iucnRef.matureIndividuals));
    if (iucnRef.published) poolParts.push(String(iucnRef.published));
    if (iucnRef.assessed) poolParts.push(String(iucnRef.assessed));
    if (iucnRef.criteria) poolParts.push(String(iucnRef.criteria));
    if (iucnRef.generationLength) poolParts.push(String(iucnRef.generationLength));
  }

  const pool = poolParts.join(' ').toLowerCase().replace(/,(?=\d{3}\b)/g, '');

  const found = [];
  const re = /\d[\d,]*(?:\.\d+)?/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0].replace(/,(?=\d{3}\b)/g, '').replace(/[,.]$/, '');
    const val = parseFloat(raw);
    if (Number.isNaN(val)) continue;
    if (val >= YEAR_MIN && val <= YEAR_MAX && Number.isInteger(val)) continue;
    if (val <= SMALL) continue;
    if (pool.includes(raw)) continue;
    if (found.indexOf(raw) === -1) found.push(raw);
  }

  if (found.length) {
    warn(`正文含 ${found.length} 个未在数据源中出现的数字：${found.slice(0, 8).join(', ')}${found.length > 8 ? '…' : ''}`);
  }
}

function checkFaq(s, err, warn) {
  const faq = buildFaq(s);
  if (faq.length < 4) {
    err(`FAQ 仅 ${faq.length} 条，至少应有 4 条（体型、分布、食性、分类）`);
    return;
  }

  const pool = [
    ...(s.facts || []).map((f) => f.value),
    s.summary || '',
    s.diet || '',
    s.range ? s.range.headline : '',
    s.range ? s.range.note : '',
    s.iucnYear ? String(s.iucnYear) : '',
    s.iucnLabel || '',
    ...(s.sections || []).flatMap((x) => x.paras || [])
  ].join(' ').toLowerCase().replace(/,(?=\d{3}\b)/g, '');

  faq.forEach((item, i) => {
    if (!item.q || item.q.length < 10) err(`FAQ 第 ${i + 1} 条问题过短或为空`);
    if (!item.a || item.a.length < 20) err(`FAQ 第 ${i + 1} 条「${item.q}」答案过短（<20 字符）`);
    if (/\bundefined\b|\bNaN\b/.test(item.a)) err(`FAQ 第 ${i + 1} 条答案含 undefined/NaN，字段缺失`);

    if (item.custom) {
      numbers(item.a).forEach((n) => {
        if (!pool.includes(n)) {
          err(`手写 FAQ「${item.q}」里的数字 ${n} 在数据层找不到来源`);
        }
      });
      (item.src || []).forEach((idx) => {
        if (!Array.isArray(s.references) || idx < 0 || idx >= s.references.length) {
          err(`手写 FAQ「${item.q}」的 src=${idx} 超出 references 范围`);
        }
      });
      if (!item.src || !item.src.length) {
        warn(`手写 FAQ「${item.q}」没有标注 src，读者无法追溯来源`);
      }
    }
  });
}

const EDITORIAL = [
  { re: /\b(beautiful|magnificent|majestic|breathtaking|gorgeous)\b/i, msg: '主观审美形容词' },
  { re: /\b(iconic|beloved|charismatic|fascinating|remarkable|extraordinary)\b/i, msg: '主观评价词' },
  { re: /\b(sadly|unfortunately|tragically|heartbreaking|shockingly)\b/i, msg: '情绪化副词' },
  { re: /plays? (a |an )?(crucial|vital|key|important|significant) role/i, msg: '陈词滥调：plays a ... role' },
  { re: /(is|are) (an? )?(important|key|vital) (indicator|species|component)/i, msg: '陈词滥调：important indicator' },
  { re: /a testament to|serves as a reminder|stands as a symbol/i, msg: '陈词滥调：a testament to' },
  { re: /it is worth noting|it should be noted|needless to say/i, msg: '冗余引导语' },
  { re: /\bwe (believe|think|feel|argue)\b|\bin our (view|opinion)\b/i, msg: '第一人称' },
  { re: /in recent years|in modern times|in today's world/i, msg: '模糊时间表述' },
  { re: /due to (human activities|human impact|human activity)/i, msg: '空泛归因' },
  { re: /\b(significantly|dramatically|drastically|massively)\b/i, msg: '夸张副词' }
];

function checkEditorial(s, err, warn) {
  const text = bodyOf(s);
  if (!text) return;
  const seen = new Set();
  EDITORIAL.forEach((rule) => {
    const m = text.match(rule.re);
    if (!m) return;
    if (seen.has(rule.msg)) return;
    seen.add(rule.msg);
    const snippet = text.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, ' ');
    err(`${rule.msg} —— 「…${snippet}…」`);
  });
}

function checkContent(data) {
  const errors = [];
  const warnings = [];

  (data.species || []).forEach((s) => {
    const at = `species ${s.slug}`;
    const err = (msg) => errors.push({ where: at, msg });
    const warn = (msg) => warnings.push({ where: at, msg });

    checkSummary(s, err, warn);
    checkPortability(s, warn);
    checkFaq(s, err, warn);
    checkBodyNumbers(s, warn);
    checkEditorial(s, err, warn);

    const cited = (s.facts || []).filter((f) => typeof f.src === 'number').length;
    const total = (s.facts || []).length;
    if (total && cited / total < 0.5) {
      warn(`facts 只有 ${cited}/${total} 条标注了来源，其余数字读者无法追溯`);
    }
  });

  return { errors, warnings };
}

module.exports = { checkContent };

if (require.main === module) {
  const fs = require('fs');
  const path = require('path');
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'species.json'), 'utf8'));
  const res = checkContent(data);
  if (res.warnings.length) {
    console.log(`\n内容层警告 ${res.warnings.length} 条：`);
    res.warnings.forEach((w) => console.log(`  · [${w.where}] ${w.msg}`));
  }
  if (res.errors.length) {
    console.log(`\n内容层错误 ${res.errors.length} 条：`);
    res.errors.forEach((e) => console.log(`  · [${e.where}] ${e.msg}`));
    process.exit(1);
  }
  if (!res.warnings.length) console.log('内容层校验通过。');
}
