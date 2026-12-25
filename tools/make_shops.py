# Builds the shop list that ships with the app, so finding a mechanic needs no map service, no key,
# and never sends anyone's location anywhere.
#
#   uv run --with duckdb tools/make_shops.py
#
# Shops: Overture Maps places, open data from Meta, Microsoft and others (see CREDITS.md).
# ZIP codes: US Census Bureau gazetteer. Both are read straight from the publisher.
# The first run takes about two minutes and keeps a copy in tools/src-assets/, so later runs are quick.
import json, math, os, re, shutil, struct, sys, urllib.request, zipfile
from collections import defaultdict
from pathlib import Path

RELEASE = '2026-12-16.0'
GAZETTEER = 'https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2026_Gazetteer/2026_Gaz_zcta_national.zip'
ROOT = Path(__file__).resolve().parent.parent
KEEP, OUT = ROOT / 'tools/src-assets', ROOT / 'assets/shops'
SURE = 0.75            # Overture's own score for "this place really exists"
CELL = 0.04            # about 2.5 miles. Each little square keeps only its best few, so cities stay small to load
BEST = {'fix': 7, 'tire': 4, 'tow': 3, 'dealer': 6}

KINDS = {
    'fix': ['automotive_repair', 'brake_service_and_repair', 'engine_repair_service', 'hybrid_car_repair', 'auto_electrical_repair', 'transmission_repair', 'exhaust_and_muffler_repair', 'automotive_service'],
    'tire': ['tire_dealer_and_repair', 'tire_shop'],
    'tow': ['towing_service', 'emergency_roadside_service', 'roadside_assistance'],
    'dealer': ['auto_dealer'],
}
GROUP = {t: g for g, ts in KINDS.items() for t in ts}
MAKES = r'acura|alfa romeo|audi|bmw|buick|cadillac|chevrolet|chevy|chrysler|dodge|fiat|ford|genesis|gmc|honda|hyundai|infiniti|jaguar|jeep|kia|land rover|lexus|lincoln|mazda|mercedes|mini|mitsubishi|nissan|porsche|ram|rivian|subaru|tesla|toyota|volkswagen|vw|volvo'

rx = lambda s: re.compile(s, re.I)
STRONG = rx(r'auto(motive|mobile)? ?(repair|care|service|clinic|tech|center|works|doctor|shop)|car (repair|care|clinic|doctor)|mechanic|brake|muffler|transmission|tune.?up|complete auto|tire (&|and) (auto|service)|repair')
FIXES = rx(r'auto|car\b|cars\b|garage|repair|service|mechanic|motor|import|tech|exhaust|tire|brake|muffler|transmission|diagnos|midas|meineke|firestone|goodyear|pep boys|monro|ntb|aamco|big o|les schwab|jiffy|valvoline|precision tune|christian brothers|mavis|sears')
# Places that share the category but don't fix a student's car.
OTHER = rx(r'collision|body ?(shop|work|&|and)|\bbody\b|paint|detail|tint|wrap\b|audio|stereo|alarm|salvage|junk|dismantl|\bparts\b|used cars|car ?wash|\bspa\b|academy|school|college|motorcycle|\bcycles?\b|diesel|truck|trailer|\brvs?\b|marine|boat|golf|glass|windshield|upholster|insurance|rental|rent |storage|fleet|racing|\brace\b|custom|kustom|restor|classic|hot ?rod|wheel repair|\brims?\b|interlock|barcode|\bkeys?\b|locksmith|sales\b|motorsport|aviation|aircraft|bicycle|bike|tractor|equipment|forklift|hydraulic|heat (&|and) air|appliance|phone|computer|livery|transportation|logistics|inspection|smog|emission|registration|title')
QUICK = rx(r'quick lube|oil change|jiffy lube|valvoline')
TOWS, NOT_TOW = rx(r'\btow|wreck|recover|roadside|road service'), rx(r'boat|marine|rope|supply|trailer|equipment|school')
NOT_DEALER = rx(r'collision|body|parts|used|pre-?owned|finance|leasing|fleet|commercial|truck center|motorcycle|marine|wash|insurance|powersports|sales professional|consultant|salesman|salesperson| at ')
TAGS = [('r', rx(r'repair|mechanic|auto(motive)? ?(care|service|center)|car care')), ('t', rx(r'\btires?\b|goodyear|firestone|discount tire|\bntb\b|les schwab|big o')), ('b', rx(r'brake|midas|meineke')), ('x', rx(r'transmission|aamco')), ('u', rx(r'muffler|exhaust|midas|meineke')), ('e', rx(r'hybrid|electric|\bev\b')), ('o', rx(r'\btow(ing)?\b|wrecker')), ('m', rx(r'\bmobile (mechanic|auto|repair|brake|tire|service|oil)|\bmobile$|we come to you'))]
BY_TYPE = {'transmission_repair': 'x', 'brake_service_and_repair': 'b', 'exhaust_and_muffler_repair': 'u', 'hybrid_car_repair': 'e', 'auto_electrical_repair': 'e', 'tire_dealer_and_repair': 'tr', 'tire_shop': 't'}
NO_SITE = rx(r'facebook|instagram|yelp|google|linktr|tiktok|youtube|twitter|wixsite|business\.site')


def extract(db: Path) -> None:
    import duckdb
    c = duckdb.connect(str(db))
    c.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET threads=6; SET memory_limit='1800MB'; SET preserve_insertion_order=false")
    types = ','.join(f"'{t}'" for t in GROUP)
    c.execute(f"""CREATE OR REPLACE TABLE us AS SELECT names.primary n, taxonomy.primary t, confidence cf, operating_status st, phones ph, websites[1] w,
      addresses[1].freeform ad, addresses[1].locality ct, (bbox.xmin+bbox.xmax)/2 x, (bbox.ymin+bbox.ymax)/2 y, list_distinct(list_transform(sources, lambda s: s.license)) lic
      FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place/*', hive_partitioning=1)
      WHERE bbox.xmin BETWEEN -172 AND -65 AND bbox.ymin BETWEEN 17 AND 72 AND addresses[1].country IN ('US','PR') AND taxonomy.primary IN ({types})""")
    c.close()


def rows(db: Path) -> list:
    import duckdb
    c = duckdb.connect(str(db), read_only=True)
    types = ','.join(f"'{t}'" for t in GROUP)
    # The Foursquare part of the data has a different license, so it is left out.
    return c.execute(f"""SELECT n, t, cf, ph[1], w, ad, ct, x, y FROM us WHERE t IN ({types}) AND cf >= {SURE} AND ph[1] IS NOT NULL
      AND coalesce(st,'') <> 'permanently_closed' AND NOT list_contains(lic, 'Apache-2.0') ORDER BY cf DESC, n, y, x""").fetchall()


def clean_name(n: str) -> str:
    n = re.sub(r'\s+', ' ', n.replace('\u2019', "'").replace('\u2018', "'")).strip(' -|,.')
    n = re.sub(r',? ?\b(llc|l\.l\.c|inc|incorporated|corp|co|ltd)\b\.?$', '', n, flags=re.I).strip(' ,-')
    if n.isupper() and len(n) > 6: n = re.sub(r"[A-Z]+('[A-Z]+)?", lambda m: m[0] if len(m[0]) < 4 else m[0].capitalize(), n)
    return n


def clean_street(ad: str | None) -> str:
    return re.sub(r'\s+', ' ', re.sub(r'\S+@\S+', '', ad or '')).strip(' ,')[:48]


def group_of(name: str, kind: str) -> str | None:
    g = GROUP[kind]
    if g == 'fix':
        if kind == 'automotive_service' and not STRONG.search(name): return None
        if QUICK.search(name) or not FIXES.search(name): return None
        return None if OTHER.search(name) and not (STRONG.search(name) and not re.search(r'collision|truck|diesel|sales\b|motorcycle|marine|glass|detail', name, re.I)) else g
    if g == 'tire': return g if FIXES.search(name) and not re.search(r'truck|industrial|wholesale|commercial|recycl|logistic|\btools?\b|dealer|chevrolet|\bford\b|toyota', name, re.I) else None
    if g == 'tow': return g if TOWS.search(name) and not NOT_TOW.search(name) else None
    return g if re.search(rf'\b({MAKES})\b', name, re.I) and not NOT_DEALER.search(name) else None


def tags_of(name: str, kind: str, g: str) -> str:
    if g == 'dealer': return 'd'
    base = {'fix': 'r', 'tire': 't', 'tow': 'o'}[g] + BY_TYPE.get(kind, '')
    more = ''.join(k for k, r in TAGS if r.search(name) and not (g == 'tow' and k == 'r' and not re.search(r'repair|mechanic', name, re.I)))
    return ''.join(dict.fromkeys(base + more))


def shops(found: list) -> list:
    seen, cells, out = set(), defaultdict(int), []
    for n, kind, cf, ph, w, ad, ct, x, y in found:
        phone = re.sub(r'\D', '', ph or '')[-10:]
        if not re.fullmatch(r'[2-9]\d\d[2-9]\d{6}', phone): continue
        name = clean_name(n)
        if '@' in name or not 3 <= len(name) <= 56 or re.search(r'[^\x20-\x7e\u00c0-\u017f]', name): continue
        g = group_of(name, kind)
        if not g: continue
        near = (round(y, 2), round(x, 2))
        if phone in seen or (name.lower(), near) in seen: continue
        cell = (g, math.floor(y / CELL), math.floor(x / CELL))
        if cells[cell] >= BEST[g]: continue
        cells[cell] += 1; seen.add(phone); seen.add((name.lower(), near))
        host = re.sub(r'^https?://(www\.)?', '', w or '').split('/')[0].split('?')[0].lower()
        host = host if re.fullmatch(r'[a-z0-9.-]{4,40}', host) and not NO_SITE.search(host) else ''
        out.append((y, x, name, tags_of(name, kind, g), phone, clean_street(ad), (ct or '').strip()[:30], host))
    return out


def write_tiles(found: list) -> dict:
    tiles = defaultdict(list)
    for s in found: tiles[(math.floor(s[0]), math.floor(s[1]))].append(s)
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    for (a, b), xs in tiles.items():
        cities = sorted({s[6] for s in xs}); at = {c: i for i, c in enumerate(cities)}
        body = {'c': cities, 's': [[n, k, round((y - a) * 1e4), round((x - b) * 1e4), p, ad, at[ct], h] for y, x, n, k, p, ad, ct, h in sorted(xs)]}
        (OUT / f'{a}_{b}.json').write_text(json.dumps(body, ensure_ascii=False, separators=(',', ':')))
    (OUT / 'index.json').write_text(json.dumps({'from': RELEASE, 'shops': len(found), 'tiles': {f'{a}_{b}': len(xs) for (a, b), xs in sorted(tiles.items())}}, separators=(',', ':')))
    return tiles


def write_zips(path: Path) -> int:
    lines = zipfile.ZipFile(path).read('2026_Gaz_zcta_national.txt').decode().splitlines()[1:]
    recs = sorted((int(f[0]), float(f[6]), float(f[7])) for f in (l.strip().split('|') for l in lines) if f[0].isdigit())
    (ROOT / 'assets/zips.bin').write_bytes(b''.join(struct.pack('<Iff', *r) for r in recs))
    return len(recs)


if __name__ == '__main__':
    KEEP.mkdir(exist_ok=True)
    db = Path(sys.argv[1]) if len(sys.argv) > 1 else KEEP / 'shops.duckdb'
    gaz = KEEP / 'zcta.zip'
    if not db.exists(): extract(db)
    if not gaz.exists(): urllib.request.urlretrieve(GAZETTEER, gaz)
    found = shops(rows(db)); tiles = write_tiles(found)
    size = sum(f.stat().st_size for f in OUT.iterdir()); big = max(OUT.iterdir(), key=lambda f: f.stat().st_size)
    kinds = defaultdict(int)
    for s in found: kinds[s[3][0]] += 1
    print(f'{len(found)} shops {dict(kinds)} in {len(tiles)} squares, {size / 1e6:.1f} MB, biggest {big.name} {big.stat().st_size / 1e3:.0f} KB')
    print(write_zips(gaz), 'ZIP codes,', os.path.getsize(ROOT / 'assets/zips.bin') // 1000, 'KB')
