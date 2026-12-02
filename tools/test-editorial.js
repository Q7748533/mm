const fs = require('fs');
const path = require('path');
const { checkContent } = require('../content');

const raw = fs.readFileSync(path.join(__dirname, '..', 'data', 'species.json'), 'utf8');
const clone = () => JSON.parse(raw);

const cases = [
  ['正常正文', (d) => d, false],
  ['主观形容词', (d) => {
    d.species[0].sections[0].paras[0] = 'This magnificent creature lives in the mountains above the tree line, where the air is thin and the ground is loose.';
    return d;
  }, true],
  ['陈词滥调', (d) => {
    d.species[0].sections[0].paras[0] = 'The snow leopard plays a crucial role in the mountain ecosystem, and its presence indicates a healthy landscape overall.';
    return d;
  }, true],
  ['情绪化副词', (d) => {
    d.species[0].sections[0].paras[0] = 'Sadly, the population has declined across most of its range, and the trend shows no sign of reversing soon.';
    return d;
  }, true],
  ['第一人称', (d) => {
    d.species[0].sections[0].paras[0] = 'We believe the population is smaller than the official estimate, based on camera trap data from the last decade.';
    return d;
  }, true],
  ['模糊时间', (d) => {
    d.species[0].sections[0].paras[0] = 'In recent years the species has become harder to find, as roads and mines have opened up the valleys it depends on.';
    return d;
  }, true],
  ['空泛归因', (d) => {
    d.species[0].sections[0].paras[0] = 'The decline is due to human activities across the mountain range, which have fragmented the habitat it needs to survive.';
    return d;
  }, true],
  ['夸张副词', (d) => {
    d.species[0].sections[0].paras[0] = 'The population has declined significantly across most of its range, and the trend shows no sign of reversing at any point.';
    return d;
  }, true]
];

let pass = 0;
let fail = 0;

cases.forEach(([name, mutate, shouldFail]) => {
  const res = checkContent(mutate(clone()));
  const blocked = res.errors.length > 0;
  const ok = blocked === shouldFail;
  if (ok) pass++; else fail++;
  const detail = blocked ? res.errors[0].msg.slice(0, 60) : '—';
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  →  ${blocked ? '拦截' : '放行'}  ${detail}`);
});

console.log(`\n${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
