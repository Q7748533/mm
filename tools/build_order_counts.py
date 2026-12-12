"""从 MDD CSV 生成目级计数，供 /list-of-mammals 使用。

MDD 升级后重跑：python tools/build_order_counts.py
"""
import csv, json, io, os
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data', 'MDD_v2.5_6904species.csv')
OUT = os.path.join(ROOT, 'data', 'order-counts.json')

EXAMPLES = {
    'Rodentia': 'Capybara, house mouse, Eurasian beaver',
    'Chiroptera': 'Flying foxes, horseshoe bats, vesper bats',
    'Eulipotyphla': 'Hedgehogs, shrews, moles',
    'Primates': 'Chimpanzees, macaques, lemurs',
    'Artiodactyla': 'Cattle, deer, hippopotamuses, whales',
    'Carnivora': 'Cats, dogs, bears, seals',
    'Diprotodontia': 'Kangaroos, koalas, wombats',
    'Didelphimorphia': 'Opossums of the Americas',
    'Lagomorpha': 'Rabbits, hares, pikas',
    'Dasyuromorphia': 'Tasmanian devil, quolls, dunnarts',
    'Afrosoricida': 'Tenrecs and golden moles',
    'Peramelemorphia': 'Bandicoots and bilbies',
    'Cingulata': 'Armadillos',
    'Scandentia': 'Treeshrews',
    'Macroscelidea': 'Elephant shrews, or sengis',
    'Perissodactyla': 'Horses, rhinoceroses, tapirs',
    'Pilosa': 'Sloths and anteaters',
    'Pholidota': 'Pangolins',
    'Paucituberculata': 'Shrew opossums',
    'Hyracoidea': 'Hyraxes',
    'Monotremata': 'Platypus and echidnas',
    'Sirenia': 'Dugong and manatees',
    'Proboscidea': 'Elephants',
    'Microbiotheria': 'Monito del monte',
    'Notoryctemorphia': 'Marsupial moles',
    'Dermoptera': 'Colugos, or flying lemurs',
    'Tubulidentata': 'Aardvark',
}

rows = list(csv.DictReader(io.open(SRC, encoding='utf-8')))
total = len(rows)
order_counts = Counter(r['order'] for r in rows)

status = Counter()
for r in rows:
    raw = (r.get('iucnStatus') or '').strip()
    key = raw.split(' ')[0] if raw else 'NE'
    status[key] += 1

payload = {
    'source': 'Mammal Diversity Database v2.5',
    'total': total,
    'orders': dict(sorted(order_counts.items(), key=lambda kv: -kv[1])),
    'status': {k: status.get(k, 0) for k in ('LC', 'NT', 'VU', 'EN', 'CR', 'DD', 'NE', 'EX', 'EW')},
    'examples': EXAMPLES,
}

io.open(OUT, 'w', encoding='utf-8', newline='').write(
    json.dumps(payload, ensure_ascii=False, indent=2) + '\n'
)
print(f'{total} 物种 / {len(order_counts)} 目 → {OUT}')
print('状态:', payload['status'])
