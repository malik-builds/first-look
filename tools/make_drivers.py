# Splits real complaints filed with the US government (NHTSA, public domain) into training and test, by car model, so no car is in both.
import json, random, re, sys
rows = json.load(open(sys.argv[1])); random.seed(11)
MAP = {'SERVICE BRAKES': ['brakes'], 'SERVICE BRAKES, HYDRAULIC': ['brakes'], 'STEERING': ['steer'], 'TIRES': ['tire'], 'POWER TRAIN': ['gear', 'power'], 'EXTERIOR LIGHTING': ['elec', 'light']}
KEY = {'brakes': r'brak|pedal|stop', 'steer': r'steer|wheel|pull|turn', 'tire': r'tire|flat|tread|blow', 'gear': r'gear|shift|transmission|clutch|neutral|park|slip|jerk|shudder', 'elec': r'light|lamp|bulb|headl'}
TESTCARS = {'camry', 'jetta', 'sentra', 'cruze', 'optima', 'impreza'}; out = {'train': [], 'test': []}; seen = set()
for make, model, year, odi, comp, text in rows:
    t = ' '.join(text.split()); low = t.lower()
    if comp not in MAP or not 40 < len(t) < 240 or low in seen or re.search(r'recall|the contact|\bvin\b|\d{5,}|dealer has informed|\[xxx\]|tl\*', low): continue
    p = MAP[comp][0]
    if not re.search(KEY[p], low): continue
    seen.add(low); out['test' if model in TESTCARS else 'train'].append({'t': t.lower() if t.isupper() else t, 'p': p, 'alt': MAP[comp][1:], 'src': odi})
def cap(v, n):
    by = {}
    for r in random.sample(v, len(v)): by.setdefault(r['p'], []).append(r)
    return [r for q in by.values() for r in q[:n]]
json.dump(cap(out['train'], 70), open('data/drivers_train.json', 'w'), indent=0); json.dump(cap(out['test'], 50), open('tests/drivers.json', 'w'), indent=0)
import collections; [print(k, collections.Counter(r['p'] for r in json.load(open(f)))) for k, f in (('train', 'data/drivers_train.json'), ('test', 'tests/drivers.json'))]
