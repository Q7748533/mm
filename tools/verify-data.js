const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'species.json'), 'utf8'));
const src = path.join(ROOT, 'data', 'pantheria.txt');

if (!fs.existsSync(src)) {
  console.error('缺少 data/pantheria.txt。下载地址：');
  console.error('https://esapubs.org/archive/ecol/E090/184/PanTHERIA_1-0_WR05_Aug2008.txt');
  process.exit(1);
}

const raw = fs.readFileSync(src, 'latin1');
const lines = raw.split(/\r?\n/);
const header = lines[0].split('\t');
const col = (n) => header.indexOf(n);

const I = {
  bin: col('MSW05_Binomial'),
  mass: col('5-1_AdultBodyMass_g'),
  len: col('13-1_AdultHeadBodyLen_mm'),
  gest: col('9-1_GestationLen_d'),
  long: col('17-1_MaxLongevity_m')
};

const table = new Map();
for (let i = 1; i < lines.length; i++) {
  const c = lines[i].split('\t');
  if (c.length < 10) continue;
  const bin = (c[I.bin] || '').trim().toLowerCase();
  if (bin) table.set(bin, c);
}

function lookup(binomial) {
  const key = binomial.toLowerCase();
  if (table.has(key)) return { row: table.get(key), exact: true };
  const epithet = key.split(' ')[1];
  for (const [k, v] of table) {
    if (k.split(' ')[1] === epithet) return { row: v, exact: false, matched: k };
  }
  return null;
}

function range(value) {
  const v = String(value).toLowerCase();
  const nums = (String(value).match(/\d+(?:[.,]\d+)?/g) || []).map((n) => parseFloat(n.replace(',', '')));
  if (!nums.length) return null;
  let lo = Math.min(...nums);
  let hi = Math.max(...nums);
  if (/\bup to\b|at most|maximum/.test(v)) lo = 0;
  if (/\bat least\b|minimum/.test(v)) hi = Number.MAX_SAFE_INTEGER;
  return { lo, hi };
}

function toRefUnit(value, kind, refUnit) {
  const v = String(value).toLowerCase();
  if (kind === 'mass') return /\bkg\b/.test(v) ? 1000 : 1;
  if (kind === 'len') {
    if (/\bcm\b/.test(v)) return 10;
    if (/\bm\b/.test(v) && !/\bmm\b/.test(v)) return 1000;
    return 1;
  }
  if (kind === 'time') {
    if (refUnit === 'day') {
      if (/year|yr/.test(v)) return 365.25;
      if (/month/.test(v)) return 30.44;
      if (/week/.test(v)) return 7;
      return 1;
    }
    if (refUnit === 'month') {
      if (/year|yr/.test(v)) return 12;
      if (/\bday/.test(v)) return 1 / 30.44;
      return 1;
    }
  }
  return 1;
}

const MAP = [
  { test: /weight|mass/i, kind: 'mass', ref: '5-1_AdultBodyMass_g', refUnit: 'g', label: '体重' },
  { test: /head.*body|body length|length/i, kind: 'len', ref: '13-1_AdultHeadBodyLen_mm', refUnit: 'mm', label: '头体长' },
  { test: /gestation/i, kind: 'time', ref: '9-1_GestationLen_d', refUnit: 'day', label: '妊娠期' },
  { test: /lifespan|longevity/i, kind: 'time', ref: '17-1_MaxLongevity_m', refUnit: 'month', label: '寿命', soft: true }
];

const KNOWN = {
  'polar-bear': {
    Gestation: 'PanTHERIA 记录的是活跃妊娠期（64.66 天），页面写的是交配到产仔的总时长（8 个月，含延迟着床）'
  }
};

let checked = 0;
let ok = 0;
const issues = [];

for (const s of data.species) {
  const hit = lookup(s.scientific);
  console.log(`\n${s.name} (${s.scientific})`);
  if (!hit) {
    console.log('  — PanTHERIA 无记录，跳过');
    continue;
  }
  if (!hit.exact) console.log(`  ⚠ 未精确匹配，用同名种 ${hit.matched} 代替`);

  for (const f of s.facts || []) {
    const rule = MAP.find((m) => m.test.test(f.label));
    if (!rule) continue;
    const idx = col(rule.ref);
    const refRaw = parseFloat(hit.row[idx]);
    if (isNaN(refRaw)) {
      console.log(`  · ${f.label}: PanTHERIA 该字段为空`);
      continue;
    }
    const r = range(f.value);
    if (!r) continue;
    const k = toRefUnit(f.value, rule.kind, rule.refUnit);
    const lo = r.lo * k;
    const hi = r.hi * k;
    checked++;

    if (refRaw >= lo * 0.95 && refRaw <= hi * 1.05) {
      ok++;
      console.log(`  ✓ ${f.label}: 页面 ${f.value} 覆盖数据库值 ${refRaw} ${rule.refUnit}`);
    } else if (KNOWN[s.slug] && KNOWN[s.slug][f.label]) {
      ok++;
      console.log(`  ✓ ${f.label}: 已知语义差异 — ${KNOWN[s.slug][f.label]}`);
    } else {
      const mid = (lo + hi) / 2;
      const diff = Math.abs(refRaw - mid) / mid;
      const level = rule.soft ? '⚠' : diff < 0.25 ? '⚠' : '✗';
      issues.push({
        soft: !!rule.soft,
        text: `${s.slug} ${f.label}: 页面「${f.value}」，PanTHERIA 为 ${refRaw} ${rule.refUnit}（偏差 ${Math.round(diff * 100)}%）`
      });
      console.log(`  ${level} ${f.label}: 页面 ${f.value} vs 数据库 ${refRaw} ${rule.refUnit}（偏差 ${Math.round(diff * 100)}%）`);
    }
  }
}

console.log('\n' + '-'.repeat(60));
const hard = issues.filter((i) => !i.soft);
console.log(`可量化字段 ${checked} 项，区间覆盖 ${ok} 项，硬性不一致 ${hard.length} 项，软提示 ${issues.length - hard.length} 项`);

if (issues.length) {
  console.log('\n需要核对：');
  issues.forEach((i) => console.log(`  ${i.soft ? '⚠' : '✗'} ` + i.text));
}
if (hard.length) process.exit(1);
