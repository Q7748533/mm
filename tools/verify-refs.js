const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'species.json'), 'utf8'));
const UA = 'worldmammals/1.0 (mailto:hello@worldmammals.com)';

const STOP = new Set(['the', 'a', 'an', 'of', 'and', 'in', 'on', 'for', 'to', 'with', 'from', 'by']);

function keyWords(text) {
  return String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOP.has(w));
}

function doiOf(url) {
  const m = String(url).match(/10\.\d{4,9}\/[^\s"'<>]+/);
  return m ? m[0].replace(/[.,;)]+$/, '') : null;
}

async function lookup(doi) {
  const res = await fetch('https://api.crossref.org/works/' + encodeURIComponent(doi), {
    headers: { 'User-Agent': UA, Accept: 'application/json' }
  });
  if (!res.ok) return { found: false, status: res.status };
  const j = await res.json();
  const m = j.message;
  return {
    found: true,
    title: (m.title && m.title[0]) || '',
    year: (m.issued && m.issued['date-parts'][0][0]) || '',
    journal: (m['container-title'] && m['container-title'][0]) || ''
  };
}

(async () => {
  let verified = 0;
  let mismatched = 0;
  let missing = 0;
  let skipped = 0;
  const problems = [];

  for (const s of data.species) {
    console.log('\n' + s.slug);
    for (let i = 0; i < (s.references || []).length; i++) {
      const ref = s.references[i];
      const doi = doiOf(ref.url || '');
      const label = `  [${i}] ${ref.text.slice(0, 60)}${ref.text.length > 60 ? '…' : ''}`;

      if (!doi) {
        skipped++;
        console.log(label + '  — 无 DOI，跳过');
        continue;
      }

      try {
        const info = await lookup(doi);
        if (!info.found) {
          missing++;
          problems.push(`${s.slug} [${i}] DOI 查询失败（HTTP ${info.status}）：${doi}`);
          console.log(label + `  ✗ 未找到 (${doi})`);
          continue;
        }
        const refWords = new Set(keyWords(ref.text));
        const titleWords = keyWords(info.title);
        const overlap = titleWords.filter((w) => refWords.has(w)).length;
        const ratio = titleWords.length ? overlap / titleWords.length : 0;

        if (ratio < 0.4) {
          mismatched++;
          problems.push(
            `${s.slug} [${i}] 标题不匹配\n      引用写的是：${ref.text}\n      DOI 实际是：${info.title} (${info.year}, ${info.journal})`
          );
          console.log(label + `  ⚠ 标题不匹配 → ${info.title.slice(0, 60)}`);
        } else {
          verified++;
          console.log(label + `  ✓ ${info.year} ${info.journal}`);
        }
      } catch (e) {
        missing++;
        problems.push(`${s.slug} [${i}] 请求失败：${e.message}`);
        console.log(label + '  ✗ 请求失败');
      }
    }
  }

  console.log('\n' + '-'.repeat(60));
  console.log(`已验证 ${verified} 条 / 标题不符 ${mismatched} 条 / 查不到 ${missing} 条 / 无 DOI ${skipped} 条`);

  if (problems.length) {
    console.log('\n需要人工处理：');
    problems.forEach((p) => console.log('  · ' + p));
    process.exit(1);
  }
})();
