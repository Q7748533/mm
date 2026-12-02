const fs = require('fs');
const path = require('path');
const { checkIucn } = require('./verify-iucn');

const raw = fs.readFileSync(path.join(__dirname, '..', 'data', 'species.json'), 'utf8');
const clone = () => JSON.parse(raw);

const cases = [
  ['正常数据', (d) => d, 'ok'],
  ['保护等级改错（VU→EN）', (d) => { d.species[0].iucn = 'EN'; return d; }, 'error'],
  ['漏掉一个国家（Nepal）', (d) => { d.species[0].range.countries = d.species[0].range.countries.filter((c) => c !== 'Nepal'); return d; }, 'warn'],
  ['多列一个国家（Brazil）', (d) => { d.species[0].range.countries.push('Brazil'); return d; }, 'warn'],
  ['评估年份差 3 年', (d) => { d.species[0].iucnYear = 2014; return d; }, 'warn'],
  ['国家名用别名（Russian Federation→Russia）', (d) => {
    d.species[0].range.countries = d.species[0].range.countries.map((c) => (c === 'Russia' ? 'Russian Federation' : c));
    return d;
  }, 'ok']
];

let pass = 0;
let fail = 0;

cases.forEach(([name, mutate, expect]) => {
  const res = checkIucn(mutate(clone()).species, { quiet: true });
  let actual = 'ok';
  if (res.errors.length) actual = 'error';
  else if (res.warnings.length) actual = 'warn';
  const ok = actual === expect;
  if (ok) pass++; else fail++;
  const detail = res.errors[0] ? res.errors[0].msg : res.warnings[0] ? res.warnings[0].msg : '—';
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  →  ${actual}  ${detail}`);
});

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
