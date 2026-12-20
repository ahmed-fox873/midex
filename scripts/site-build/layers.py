"""The layers a parcel's score is built from, published so they can be seen on the map.

Power lines by voltage, substations, the road network and the cities, straight from OpenStreetMap,
simplified hard enough to stay small on a phone. Tiles are cached, so a big country can be fetched
across several runs.

Usage: python3 scripts/site-build/layers.py ISO3 [ISO3 ...]
Writes public/data/layers/<ISO3>.json
"""
import json, math, os, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'data', 'layers')
CACHE = os.path.join(ROOT, '.cache', 'layers')
ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
UA = 'MidexSitingResearch/1.0 (land screening; contact ahissen617@gmail.com)'

os.makedirs(OUT, exist_ok=True)
os.makedirs(CACHE, exist_ok=True)


def query(bbox):
    s, w, n, e = bbox[1], bbox[0], bbox[3], bbox[2]
    box = f'{s},{w},{n},{e}'
    return ('[out:json][timeout:110];('
            f'way["power"~"^(line|minor_line|cable)$"]({box});'
            f'node["power"="substation"]({box});'
            f'way["power"="substation"]({box});'
            f'way["highway"~"^(motorway|trunk|primary|secondary)$"]({box});'
            f'node["place"~"^(city|town)$"]({box});'
            ');out geom;')


def fetch(bbox, retries=4):
    body = urllib.parse.urlencode({'data': query(bbox)}).encode()
    last = None
    for attempt in range(retries + 1):
        endpoint = ENDPOINTS[min(attempt, len(ENDPOINTS) - 1)]
        try:
            req = urllib.request.Request(endpoint, data=body, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=115) as r:
                raw = r.read().decode()
        except Exception as e:
            last = str(e)
            time.sleep(4)
            continue
        try:
            return json.loads(raw), None
        except json.JSONDecodeError:
            last = f'non-JSON reply ({len(raw)} bytes)'
            time.sleep(4)
    return None, last


def volts(tag):
    if not tag:
        return None
    best = None
    for part in str(tag).replace(',', ';').split(';'):
        part = part.strip()
        if part.isdigit():
            v = int(part)
            if v > 1000 and (best is None or v > best):
                best = v
    return best


def thin(coords, step):
    out = []
    last = None
    for lon, lat in coords:
        if last is None or abs(lon - last[0]) + abs(lat - last[1]) >= step:
            out.append([round(lon, 3), round(lat, 3)])
            last = (lon, lat)
    if coords and (not out or out[-1] != [round(coords[-1][0], 3), round(coords[-1][1], 3)]):
        out.append([round(coords[-1][0], 3), round(coords[-1][1], 3)])
    return out


def parse(payload):
    lines, subs, roads, cities = [], [], [], []
    for el in payload.get('elements', []):
        tags = el.get('tags', {})
        if el['type'] == 'node':
            lon, lat = round(el['lon'], 3), round(el['lat'], 3)
            if tags.get('power') == 'substation':
                subs.append([lon, lat, volts(tags.get('voltage'))])
            if tags.get('place') in ('city', 'town'):
                cities.append([lon, lat, tags.get('name') or '', tags.get('place')])
            continue
        geom = el.get('geometry') or []
        coords = [(p['lon'], p['lat']) for p in geom if p]
        if len(coords) < 2:
            if coords and tags.get('power') == 'substation':
                subs.append([round(coords[0][0], 3), round(coords[0][1], 3), volts(tags.get('voltage'))])
            continue
        if tags.get('power') in ('line', 'minor_line', 'cable'):
            pts = thin(coords, 0.03)
            if len(pts) >= 2:
                lines.append({'v': volts(tags.get('voltage')), 'p': pts})
        elif tags.get('power') == 'substation':
            subs.append([round(coords[0][0], 3), round(coords[0][1], 3), volts(tags.get('voltage'))])
        elif tags.get('highway') in ('motorway', 'trunk', 'primary', 'secondary'):
            pts = thin(coords, 0.06)
            if len(pts) >= 2:
                roads.append({'k': tags['highway'], 'p': pts})
    return lines, subs, roads, cities


def tiles(bbox, step=6.0):
    minLon, minLat, maxLon, maxLat = bbox
    out = []
    lon = minLon
    while lon < maxLon:
        lat = minLat
        while lat < maxLat:
            out.append((lon, lat, min(maxLon, lon + step), min(maxLat, lat + step)))
            lat += step
        lon += step
    return out


def build(iso3, bbox, budget):
    started = time.time()
    lines, subs, roads, cities = [], [], [], []
    missing = 0
    for t in tiles(bbox):
        path = os.path.join(CACHE, f'{iso3}-{round(t[0],2)}_{round(t[1],2)}.json')
        if os.path.exists(path):
            with open(path) as fh:
                part = json.load(fh)
        else:
            if time.time() - started > budget:
                missing += 1
                continue
            payload, err = fetch(t)
            if err:
                missing += 1
                print(f'  tile {t}: {err}', flush=True)
                continue
            l, s, r, c = parse(payload)
            part = {'lines': l, 'subs': s, 'roads': r, 'cities': c}
            with open(path, 'w') as fh:
                json.dump(part, fh)
        lines += part['lines']; subs += part['subs']; roads += part['roads']; cities += part['cities']
    if missing:
        return None, f'{missing} tiles still to fetch'
    payload = {
        'meta': {'country': iso3, 'source': 'OpenStreetMap via Overpass API, ODbL', 'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime())},
        'lines': lines, 'substations': subs, 'roads': roads, 'cities': cities,
    }
    path = os.path.join(OUT, f'{iso3}.json')
    with open(path, 'w') as fh:
        json.dump(payload, fh)
    return {'iso3': iso3, 'lines': len(lines), 'subs': len(subs), 'roads': len(roads), 'cities': len(cities), 'kb': round(os.path.getsize(path) / 1024)}, None


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import country_sites
    budget = float(os.environ.get('EXTRACT_BUDGET', '85'))
    for iso in sys.argv[1:]:
        meta = country_sites.country_meta(iso)
        if not meta:
            print(iso, 'not in Natural Earth')
            continue
        t0 = time.time()
        res, err = build(iso, meta['bbox'], budget)
        print(iso, res if res else f'failed: {err}', f'{round(time.time()-t0)}s', flush=True)
