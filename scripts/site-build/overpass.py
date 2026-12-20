"""Fetch the features the site screening needs straight from OpenStreetMap's Overpass API.

Why not the country PBF: Gulf states and some others ship 200 MB+ extracts that take longer to
scan than a run allows, while the features actually needed are a few MB. Overpass returns geometry
inline, so no local OSM toolchain is involved.
"""
import json, os, time, urllib.parse, urllib.request

UA = 'MidexSitingResearch/1.0 (land screening; contact ahissen617@gmail.com)'
# The main API first; the public mirror is used when the main one cannot be reached from here.
# The mirror's data is a few months behind, so its extracts are marked as such by the caller.
ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter']

AREA_TAGS = [
    ('natural', 'water'), ('natural', 'wetland'), ('landuse', 'reservoir'),
    ('landuse', 'residential'), ('landuse', 'industrial'), ('landuse', 'commercial'),
    ('landuse', 'retail'), ('landuse', 'landfill'), ('landuse', 'quarry'),
    ('landuse', 'farmland'), ('landuse', 'orchard'), ('landuse', 'vineyard'),
    ('landuse', 'meadow'), ('landuse', 'grass'),
    ('boundary', 'protected_area'), ('boundary', 'national_park'),
    ('leisure', 'nature_reserve'), ('aeroway', 'aerodrome'),
]
KIND = {
    ('natural', 'water'): 'water', ('natural', 'wetland'): 'water', ('landuse', 'reservoir'): 'water',
    ('landuse', 'residential'): 'urban', ('landuse', 'industrial'): 'urban', ('landuse', 'commercial'): 'urban',
    ('landuse', 'retail'): 'urban', ('landuse', 'landfill'): 'urban', ('landuse', 'quarry'): 'excluded',
    ('landuse', 'farmland'): 'farmland', ('landuse', 'orchard'): 'farmland', ('landuse', 'vineyard'): 'farmland',
    # meadow and grass are grazing land, not cropland: counted as available since rule v2
    ('boundary', 'protected_area'): 'protected', ('boundary', 'national_park'): 'protected',
    ('leisure', 'nature_reserve'): 'protected', ('aeroway', 'aerodrome'): 'excluded',
}

def query_for(bbox):
    s, w, n, e = bbox[1], bbox[0], bbox[3], bbox[2]
    box = f'{s},{w},{n},{e}'
    parts = [
        f'way["power"~"^(line|minor_line|cable|substation)$"]({box});',
        f'node["power"="substation"]({box});',
        f'way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"]({box});',
        f'node["place"~"^(city|town)$"]({box});',
    ]
    for k, v in AREA_TAGS:
        parts.append(f'way["{k}"="{v}"]({box});')
    return '[out:json][timeout:110];(' + ''.join(parts) + ');out geom;'

def fetch(bbox, retries=5):
    """One tile. A body that arrives truncated is retried, and reported as 'truncated' so the caller
    can split the tile instead of giving up on the country. A host that cannot be reached is skipped."""
    body = urllib.parse.urlencode({'data': query_for(bbox)}).encode()
    last = None
    for attempt in range(retries + 1):
        endpoint = ENDPOINTS[min(attempt, len(ENDPOINTS) - 1)]
        raw = None
        try:
            req = urllib.request.Request(endpoint, data=body, headers={'User-Agent': UA})
            with urllib.request.urlopen(req, timeout=110) as r:
                raw = r.read().decode()
        except Exception as e:
            last = str(e)
            time.sleep(4)
            continue
        try:
            return json.loads(raw), None
        except json.JSONDecodeError:
            if len(raw) < 5000:
                # a short non-JSON body is the server refusing the query, not a truncated download
                msg = ' '.join(raw.split())[:200]
                last = f'server refused the query: {msg}'
                break
            last = f'truncated response ({len(raw)} bytes)'
            time.sleep(2)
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

def densify(coords, step=0.03):
    out = []
    for (lon1, lat1), (lon2, lat2) in zip(coords, coords[1:]):
        d = max(abs(lon2 - lon1), abs(lat2 - lat1))
        n = max(1, int(d / step))
        for k in range(n):
            out.append((round(lon1 + (lon2 - lon1) * k / n, 3), round(lat1 + (lat2 - lat1) * k / n, 3)))
    if coords:
        out.append((round(coords[-1][0], 3), round(coords[-1][1], 3)))
    return out

def parse(payload):
    excl, grid, roads, cities = [], [], [], []
    for el in payload.get('elements', []):
        tags = el.get('tags', {})
        if el['type'] == 'node':
            if tags.get('power') == 'substation':
                grid.append((round(el['lon'], 3), round(el['lat'], 3), volts(tags.get('voltage'))))
            if tags.get('place') in ('city', 'town'):
                cities.append((round(el['lon'], 3), round(el['lat'], 3)))
            continue
        geom = el.get('geometry') or []
        coords = [(p['lon'], p['lat']) for p in geom if p]
        if len(coords) < 2:
            continue
        p = tags.get('power')
        if p in ('line', 'minor_line', 'cable'):
            v = volts(tags.get('voltage'))
            for pt in densify(coords):
                grid.append((pt[0], pt[1], v))
        elif p == 'substation':
            grid.append((round(coords[0][0], 3), round(coords[0][1], 3), volts(tags.get('voltage'))))
        if tags.get('highway') in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'):
            roads.extend(densify(coords, 0.06))
        kind = None
        for (k, v), name in KIND.items():
            if tags.get(k) == v:
                kind = name
                break
        if kind and len(coords) >= 4 and coords[0] == coords[-1]:
            excl.append({'kind': kind, 'rings': [[(round(x, 3), round(y, 3)) for x, y in coords]]})
    return excl, grid, roads, cities

def _span(t):
    return max(t[2] - t[0], t[3] - t[1])

def _dense_path(cache_key, t, cache_dir):
    return os.path.join(cache_dir, f"{cache_key or 'tile'}-dense-{round(t[0],2)}_{round(t[1],2)}")

def _dense(cache_key, t, cache_dir):
    return os.path.exists(_dense_path(cache_key, t, cache_dir))

def mark_dense(cache_key, t, cache_dir):
    open(_dense_path(cache_key, t, cache_dir), 'w').write('1')

def tiles_for(bbox, tile_deg):
    minLon, minLat, maxLon, maxLat = bbox
    tiles = []
    lon = minLon
    while lon < maxLon:
        lat = minLat
        while lat < maxLat:
            tiles.append((lon, lat, min(maxLon, lon + tile_deg), min(maxLat, lat + tile_deg)))
            lat += tile_deg
        lon += tile_deg
    return tiles

def extract(bbox, tile_deg=6.0, cache_key=None, budget_s=None, cache_dir=None):
    """Fetch the box tile by tile, caching each finished tile on disk.

    A country larger than one call can be spread over several runs: finished tiles are kept, and the
    caller learns which tiles are still missing from the returned `failed` list.
    """
    if cache_dir is None:
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        cache_dir = os.path.join(root, '.cache', 'overpass')
    os.makedirs(cache_dir, exist_ok=True)
    started = time.time()
    excl, grid, roads, cities, failed = [], [], [], [], []
    work = []
    def expand(t, depth=0):
        if depth < 3 and _span(t) > 1.4 and _dense(cache_key, t, cache_dir):
            q = tile_deg / (2 ** (depth + 1))
            for sub in tiles_for(t, q):
                expand(sub, depth + 1)
            return
        work.append(t)
    for t in tiles_for(bbox, tile_deg):
        expand(t)
    for t in work:
        name = f"{cache_key or 'tile'}-{round(t[0],2)}_{round(t[1],2)}.json"
        path = os.path.join(cache_dir, name)
        part = None
        if os.path.exists(path):
            try:
                with open(path) as fh:
                    part = json.load(fh)
            except json.JSONDecodeError:
                # a tile file left half-written by an interrupted run: drop it and fetch again
                os.remove(path)
                part = None

        if part is None and _span(t) > 2.5 and _dense(cache_key, t, cache_dir):
            # known to come back too large to parse; fetch its quarters instead
            sub, sub_failed = extract(t, tile_deg=tile_deg / 2, cache_key=cache_key, budget_s=None, cache_dir=cache_dir)
            failed.extend(sub_failed)
            excl += sub['excl']; grid += sub['grid']; roads += sub['roads']; cities += sub['cities']
            continue

        if part is None:
            if budget_s is not None and time.time() - started > budget_s:
                failed.append({'tile': t, 'error': 'not fetched yet (budget)'})
                continue
            payload, err = fetch(t)
            if err and ('truncated' in str(err) or 'refused' in str(err)) and _span(t) > 2.5:
                # mark it and stop here: its quarters are picked up by the next call, so the budget is
                # never spent on four fetches that cannot all finish
                mark_dense(cache_key, t, cache_dir)
                failed.append({'tile': t, 'error': 'too large, splitting into quarters'})
                continue
            if err:
                failed.append({'tile': t, 'error': err})
                continue
            e, g, r, c = parse(payload)
            part = {'excl': e, 'grid': g, 'roads': r, 'cities': c}
            with open(path, 'w') as fh:
                json.dump(part, fh)

        excl += part['excl']; grid += part['grid']; roads += part['roads']; cities += part['cities']
    return {'excl': excl, 'grid': grid, 'roads': roads, 'cities': cities}, failed
