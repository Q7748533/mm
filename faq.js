const STATUS = {
  EX: { label: 'Extinct', answer: 'It is listed as Extinct.' },
  EW: { label: 'Extinct in the Wild', answer: 'It survives only in captivity, and is listed as Extinct in the Wild.' },
  CR: { label: 'Critically Endangered', answer: 'Yes. It is listed as Critically Endangered.' },
  EN: { label: 'Endangered', answer: 'Yes. It is listed as Endangered.' },
  VU: { label: 'Vulnerable', answer: 'It is not classified as Endangered, but it is listed as Vulnerable, one step below.' },
  NT: { label: 'Near Threatened', answer: 'Not currently. It is listed as Near Threatened, which means it is close to qualifying.' },
  LC: { label: 'Least Concern', answer: 'No. It is listed as Least Concern.' },
  DD: { label: 'Data Deficient', answer: 'There is not enough information to say. It is listed as Data Deficient.' },
  NE: { label: 'Not Evaluated', answer: 'It has not yet been assessed against the Red List criteria.' }
};

const PROPER = /^(African|Asian|European|American|Australian|Antarctic|Arctic|Indian|Pacific|Atlantic|Mediterranean|Pallas's|Dall's|Tibetan|Himalayan|Mongolian|Siberian|Amazonian|Malagasy|Madagascan|Chinese|Japanese|Korean|Javan|Sumatran|Bornean|Caspian|Arabian|Saharan|Ethiopian|Namib|Kalahari)/;

function sentenceName(n) {
  const s = String(n).trim();
  if (PROPER.test(s)) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function article(word) {
  return /^[aeiou]/i.test(String(word).trim()) ? 'an' : 'a';
}

function joinParts(parts) {
  if (!parts.length) return '';
  if (parts.length === 1) return parts[0];
  return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
}

function fact(s, re) {
  return (s.facts || []).find((f) => re.test(f.label));
}

function buildAuto(s) {
  const items = [];
  const name = sentenceName(s.name);
  const theName = 'the ' + name;
  const aName = article(name) + ' ' + name;

  const shoulder = fact(s, /shoulder/i);
  const length = fact(s, /head.*body|body length|^length$/i);
  const weight = fact(s, /weight|mass/i);

  if (shoulder || length || weight) {
    const parts = [];
    if (shoulder) parts.push(`stands ${shoulder.value} at the shoulder`);
    if (length) parts.push(`measures ${length.value}${/head/i.test(length.label) ? ' from head to body' : ''}`);
    if (weight) parts.push(`weighs ${weight.value}`);
    items.push({
      id: 'size',
      q: `How big is ${theName}?`,
      a: `It ${joinParts(parts)}.`
    });
  }

  if (s.range && Array.isArray(s.range.countries) && s.range.countries.length) {
    const list = s.range.countries.slice(0, 4);
    const rest = s.range.countries.length - list.length;
    const where = list.join(', ') + (rest > 0 ? ` and ${rest} others` : '');
    const headline = s.range.headline || '';
    const clause = headline ? `It occurs in ${headline.charAt(0).toLowerCase() + headline.slice(1)}. ` : '';
    items.push({
      id: 'range',
      q: `Where does ${theName} live?`,
      a: `${clause}Recorded in ${where}.`
    });
  }

  if (s.diet) {
    items.push({ id: 'diet', q: `What does ${theName} eat?`, a: s.diet });
  }

  if (s.family) {
    items.push({
      id: 'family',
      q: `What family is ${theName} in?`,
      a: `It belongs to the family ${s.family}, in the order ${s.order}.`
    });
  }

  if (s.iucn && STATUS[s.iucn]) {
    const st = STATUS[s.iucn];
    const year = s.iucnYear ? ` The most recent assessment was published in ${s.iucnYear}.` : '';
    items.push({ id: 'status', q: `Is ${theName} endangered?`, a: `${st.answer}${year}` });
  }

  const pop = fact(s, /population/i);
  if (pop) {
    items.push({
      id: 'population',
      q: `How many ${name}s are left?`,
      a: `Population estimates: ${pop.value}.`
    });
  }

  (s.similar && Array.isArray(s.similar.rows) ? s.similar.rows : []).forEach((row, i) => {
    const other = sentenceName(row.name);
    const key = String(row.key || '').trim();
    const detail = key ? key.charAt(0).toLowerCase() + key.slice(1) : '';
    items.push({
      id: 'similar-' + i,
      q: `How do you tell ${aName} from ${article(other)} ${other}?`,
      a: `Key differences: ${detail}`
    });
  });

  return items;
}

function buildFaq(s) {
  const auto = buildAuto(s);
  const custom = Array.isArray(s.faq) ? s.faq : [];
  if (!custom.length) return auto;

  const overrides = new Map();
  const extras = [];
  custom.forEach((f, i) => {
    if (!f || !f.a) return;
    if (f.id) overrides.set(f.id, f);
    else if (f.q) extras.push({ id: 'custom-' + i, q: f.q, a: f.a, src: f.src || [], custom: true });
  });

  const merged = auto.map((item) => {
    const o = overrides.get(item.id);
    if (!o) return item;
    return {
      id: item.id,
      q: o.q || item.q,
      a: o.a,
      src: Array.isArray(o.src) ? o.src : [],
      custom: true
    };
  });

  return merged.concat(extras);
}

module.exports = { buildFaq, buildAuto, article, sentenceName };
