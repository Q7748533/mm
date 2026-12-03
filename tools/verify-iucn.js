const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'species.json'), 'utf8'));
const snapshotPath = path.join(ROOT, 'data', 'iucn.json');

if (!fs.existsSync(snapshotPath)) {
  console.error('缺少 data/iucn.json 快照。');
  process.exit(1);
}
const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));

const ALIAS = {
  'russian federation': 'russia',
  'congo, the democratic republic of the': 'dr congo',
  'democratic republic of the congo': 'dr congo',
  'tanzania, united republic of': 'tanzania',
  'iran, islamic republic of': 'iran',
  'korea, republic of': 'south korea',
  "korea, democratic people's republic of": 'north korea',
  'united states (aleutian is., hawaiian is.)': 'united states',
  'united states (alaska)': 'united states',
  'svalbard and jan mayen': 'svalbard',
  'côte d\'ivoire': 'ivory coast',
  'viet nam': 'vietnam',
  'lao people\'s democratic republic': 'laos',
  'syrian arab republic': 'syria',
  'venezuela, bolivarian republic of': 'venezuela',
  'micronesia, federated states of': 'micronesia',
  'brunei darussalam': 'brunei',
  'cabo verde': 'cape verde',
  'naoero': 'nauru',
  'türkiye': 'turkey'
};

function norm(name) {
  const k = String(name).toLowerCase().trim();
  return ALIAS[k] || k;
}

function compare(s, quiet) {
  const ref = snapshot.species[s.slug];
  const errors = [];
  const warnings = [];
  const say = (m) => {
    if (!quiet) console.log(m);
  };

  if (!ref) {
    warnings.push({ where: s.slug, msg: 'IUCN 快照中没有这个物种，无法比对' });
    return { errors, warnings };
  }

  if (s.iucn !== ref.category) {
    errors.push({
      where: s.slug,
      msg: `保护等级不一致：页面 ${s.iucn}，IUCN 官方 ${ref.category}（${ref.criteria || '无 criteria'}，${ref.assessed} 评估）`
    });
  }

  if (ref.published && Math.abs(Number(s.iucnYear) - ref.published) > 1) {
    warnings.push({
      where: s.slug,
      msg: `评估年份差异：页面 ${s.iucnYear}，IUCN 发布年 ${ref.published}（评估日期 ${ref.assessed}）`
    });
  }

  if (ref.countriesExtant && Array.isArray(s.range && s.range.countries)) {
    const pageSet = new Set(s.range.countries.map(norm));
    // 重引入种群也算当前分布。IUCN 分开标注，页面上合并列出。
    const iucnAll = [...ref.countriesExtant, ...(ref.countriesReintroduced || [])];
    const iucnSet = new Set(iucnAll.map(norm));
    const onlyPage = [...pageSet].filter((c) => !iucnSet.has(c));
    const onlyIucn = [...iucnSet].filter((c) => !pageSet.has(c));
    if (onlyPage.length) {
      warnings.push({ where: s.slug, msg: `页面列了但 IUCN 没有的国家：${onlyPage.join(', ')}` });
    }
    if (onlyIucn.length) {
      warnings.push({ where: s.slug, msg: `IUCN 有但页面漏掉的国家：${onlyIucn.join(', ')}` });
    }
    if (!onlyPage.length && !onlyIucn.length) {
      const re = (ref.countriesReintroduced || []).length;
      say(
        `  ✓ ${s.slug}: 分布国家与 IUCN 完全一致（${iucnSet.size} 个${re ? `，其中 ${re} 个为重引入` : ''}）`
      );
    }
  } else if (ref.countriesNote) {
    say(`  · ${s.slug}: ${ref.countriesNote}`);
  }

  return { errors, warnings };
}

function checkIucn(species, opts) {
  const quiet = opts && opts.quiet;
  const results = species.map((s) => compare(s, quiet));
  const errors = results.flatMap((r) => r.errors);
  const warnings = results.flatMap((r) => r.warnings);

  const fetched = new Date(snapshot.fetched + 'T00:00:00Z');
  const days = Math.floor((Date.now() - fetched.getTime()) / 86400000);
  if (Number.isFinite(days)) {
    if (days > 365) {
      errors.push({
        where: 'iucn.json',
        msg: `IUCN 快照已 ${days} 天未更新（抓取于 ${snapshot.fetched}）。超过 365 天视为失效，请核实后更新 fetched 字段。`
      });
    } else if (days > 180) {
      warnings.push({
        where: 'iucn.json',
        msg: `IUCN 快照已 ${days} 天未更新（抓取于 ${snapshot.fetched}）。IUCN 可能已重新评估，建议核实。`
      });
    }
  }

  if (!quiet) {
    warnings.forEach((w) => console.log(`  ⚠ [${w.where}] ${w.msg}`));
    errors.forEach((e) => console.log(`  ✗ [${e.where}] ${e.msg}`));
  }
  return { errors, warnings };
}

module.exports = { checkIucn };

if (require.main === module) {
  console.log(`IUCN 快照：${snapshot.fetched} 抓取，${Object.keys(snapshot.species).length} 个物种\n`);
  const res = checkIucn(data.species);
  console.log(
    `\n${data.species.length} 个物种比对完成：${res.errors.length} 个错误，${res.warnings.length} 个警告`
  );
  if (res.errors.length) process.exit(1);
}
