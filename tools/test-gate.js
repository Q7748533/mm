const fs = require('fs');
const path = require('path');
const { validate } = require('../validate');

const ROOT = path.join(__dirname, '..');
const raw = fs.readFileSync(path.join(ROOT, 'data', 'species.json'), 'utf8');
const imgDir = path.join(ROOT, 'public', 'assets', 'img');

const clone = () => JSON.parse(raw);
const check = (data) => validate(data, { imgDir });

const cases = [
  ['正常数据', () => clone(), false],
  ['references 清空', () => { const d = clone(); d.species[0].references = []; return d; }, true],
  ['references 只剩 1 条', () => { const d = clone(); d.species[0].references = d.species[0].references.slice(0, 1); return d; }, true],
  ['references 全部无链接', () => { const d = clone(); d.species[0].references = d.species[0].references.map((r) => ({ text: r.text, url: '' })); return d; }, true],
  ['range.points 清空', () => { const d = clone(); d.species[0].range.points = []; return d; }, true],
  ['坐标越界', () => { const d = clone(); d.species[0].range.points[0].lat = 120; return d; }, true],
  ['正文删到 2 节', () => { const d = clone(); d.species[0].sections = d.species[0].sections.slice(0, 2); return d; }, true],
  ['正文压成短句', () => { const d = clone(); d.species[0].sections = d.species[0].sections.map((s) => ({ ...s, paras: ['Short text.'] })); return d; }, true],
  ['hero 图片不存在', () => { const d = clone(); d.species[0].hero = 'no-such-file.jpg'; return d; }, true],
  ['IUCN 代码非法', () => { const d = clone(); d.species[0].iucn = 'X'; return d; }, true],
  ['slug 重复', () => { const d = clone(); d.species[1].slug = d.species[0].slug; return d; }, true],
  ['related 指向不存在物种', () => { const d = clone(); d.species[0].related = ['ghost-species']; return d; }, true],
  ['正文含占位符', () => { const d = clone(); d.species[0].sections[0].paras[0] = 'TODO: this section still needs to be written properly, including the taxonomy history and the conservation details that we have not gathered yet.'; return d; }, true],
  ['facts 只剩 2 条', () => { const d = clone(); d.species[0].facts = d.species[0].facts.slice(0, 2); return d; }, true]
];

let pass = 0;
let fail = 0;

cases.forEach(([name, build, shouldFail]) => {
  const res = check(build());
  const blocked = res.errors.length > 0;
  const ok = blocked === shouldFail;
  if (ok) pass++; else fail++;
  const first = res.errors[0] ? res.errors[0].msg : '—';
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${shouldFail ? '应拦截' : '应通过'}  ${name}  →  ${blocked ? '拦截' : '放行'}  ${blocked ? '(' + first + ')' : ''}`);
});

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
