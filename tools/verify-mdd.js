const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'species.json'), 'utf8'));
const mddPath = path.join(ROOT, 'data', 'mdd.json');

if (!fs.existsSync(mddPath)) {
  console.log('跳过 MDD 校验：缺少 data/mdd.json');
  console.log('运行 python tools/fetch_mdd.py 生成（需要先下载 data/mdd.csv）');
  process.exit(0);
}

const mdd = JSON.parse(fs.readFileSync(mddPath, 'utf8'));
const rows = mdd.species || {};

const iucnData = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'iucn.json'), 'utf8'));
  } catch (e) {
    return { species: {} };
  }
})();

const errors = [];
const warnings = [];

const ALIAS = {
  'democratic republic of the congo': 'dr congo',
  'congo, the democratic republic of the': 'dr congo',
  'republic of the congo': 'congo',
  "cote d'ivoire": "côte d'ivoire",
  'ivory coast': "côte d'ivoire",
  'russian federation': 'russia',
  'svalbard': 'norway',
  'svalbard and jan mayen': 'norway',
  'united states (alaska)': 'united states',
  'tanzania, united republic of': 'tanzania'
};

function norm(s) {
  const k = String(s || '').trim().toLowerCase();
  return ALIAS[k] || k;
}

// 已核实的分歧：IUCN 评估与 MDD 的国家名单不同，页面一律跟 IUCN。
// 命中这里只做提示，不报警；出现新的国家差异照样报警。
// 原因见 data/DATA-SOURCES.md「分布国家分歧」。
const KNOWN = {
  'african-bush-elephant': {
    onlyMdd: [
      'benin', 'burkina faso', "côte d'ivoire", 'ghana', 'guinea',
      'guinea-bissau', 'liberia', 'niger', 'senegal', 'sierra leone', 'togo'
    ],
    why: '页面按 resident + 重引入（23）；MDD 多出的是仅 passage 的布基纳法索与未列为 resident 的西非诸国'
  },
  tiger: {
    onlyMdd: ['laos'],
    why: 'IUCN 把老挝列为 Extinct，MDD 仍计为确认分布'
  },
  chimpanzee: {
    onlyPage: ['angola'],
    why: 'IUCN 把安哥拉列为 extant resident，MDD 未列该国家'
  },
  lion: {
    onlyPage: ['rwanda'],
    onlyMdd: ['burkina faso', 'eswatini', 'guinea-bissau', 'niger', 'nigeria', 'somalia'],
    why: '2025 评估把布基纳法索/尼日尔/索马里列为 possibly extant、几内亚比绍/尼日利亚列为 possibly extinct、埃斯瓦蒂尼列为 extinct；卢旺达为重引入，MDD 未列'
  }
};

function sameSet(a, b) {
  if (a.length !== b.length) return false;
  const s = new Set(b);
  return a.every((x) => s.has(x));
}

data.species.forEach((s) => {
  const ref = rows[s.slug];
  if (!ref) {
    warnings.push({ where: s.slug, msg: 'MDD 中没有匹配到该物种' });
    return;
  }

  if (norm(ref.order) !== norm(s.order)) {
    errors.push({ where: s.slug, msg: `目不一致：页面 ${s.order}，MDD ${ref.order}` });
  }
  if (norm(ref.family) !== norm(s.family)) {
    errors.push({ where: s.slug, msg: `科不一致：页面 ${s.family}，MDD ${ref.family}` });
  }
  if (norm(ref.genus) !== norm(s.genus)) {
    errors.push({ where: s.slug, msg: `属不一致：页面 ${s.genus}，MDD ${ref.genus}` });
  }
  if (norm(ref.sciName) !== norm(s.scientific)) {
    warnings.push({ where: s.slug, msg: `学名不一致：页面 ${s.scientific}，MDD ${ref.sciName}` });
  }
  if (ref.iucn && ref.iucn !== s.iucn) {
    warnings.push({ where: s.slug, msg: `MDD 的 IUCN 状态为 ${ref.iucn}，页面为 ${s.iucn}（以 IUCN 快照为准）` });
  }

  const iucnRef = (iucnData.species || {})[s.slug];
  const skipCountries = iucnRef && iucnRef.countriesNote;
  const pageCountries = (s.range && s.range.countries) || [];
  const mddCountries = ref.countriesConfirmed || [];

  if (!skipCountries && pageCountries.length && mddCountries.length) {
    const pageSet = new Set(pageCountries.map(norm));
    const mddSet = new Set(mddCountries.map(norm));
    const onlyPage = [...pageSet].filter((c) => !mddSet.has(c));
    const onlyMdd = [...mddSet].filter((c) => !pageSet.has(c));
    if (onlyPage.length || onlyMdd.length) {
      const known = KNOWN[s.slug];
      const same =
        known &&
        sameSet(onlyPage, known.onlyPage || []) &&
        sameSet(onlyMdd, known.onlyMdd || []);

      if (same) {
        // 已核实过的分歧。每跑一次都报，久了就没人看了，新分歧反而会被忽略。
        console.log(`  · [${s.slug}] 已知分歧（${onlyPage.length + onlyMdd.length} 国）：${known.why}`);
      } else {
        warnings.push({
          where: s.slug,
          msg: `国家列表与 MDD 有分歧（页面 ${pageSet.size} / MDD ${mddSet.size}）：${
            onlyPage.length ? '仅页面有 ' + onlyPage.slice(0, 3).join(', ') : ''
          }${onlyPage.length && onlyMdd.length ? '；' : ''}${
            onlyMdd.length ? '仅 MDD 有 ' + onlyMdd.slice(0, 3).join(', ') : ''
          }`
        });
      }
    }
  }
});

if (warnings.length) {
  warnings.forEach((w) => console.log(`  ⚠ [${w.where}] ${w.msg}`));
}
if (errors.length) {
  errors.forEach((e) => console.log(`  ✗ [${e.where}] ${e.msg}`));
}

console.log(
  `\nMDD ${mdd.version || '?'}：比对 ${Object.keys(rows).length} 个物种，${errors.length} 个错误，${warnings.length} 个警告`
);

if (errors.length) process.exit(1);
