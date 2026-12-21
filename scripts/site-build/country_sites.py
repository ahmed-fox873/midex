"""Land-level screening for any country, the same method as the Egypt build.

Per country:
  land      Natural Earth country polygon (public domain)
  slope     AWS Terrain Tiles (Mapzen terrarium, public), screened at 5%
  exclusions OpenStreetMap via Overpass API (ODbL): water, urban, farmland, other, protected (incomplete)
  grid      nearest connection and its tagged voltage, with an untagged line treated as UNKNOWN, not low
  access    distance to roads and to cities
  resource  NASA POWER climatology 2001-2025, one degree (coarse and stated as such on the page)

Usage: python3 scripts/site-build/country_sites.py ISO3 [ISO3 ...]
Writes public/data/sites/<ISO3>.json and updates public/data/sites/index.json as each country finishes.
"""
import glob, json, math, os, sys, time, urllib.request
from collections import Counter
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, '.cache')
OUT = os.path.join(ROOT, 'public', 'data', 'sites')
PBF_DIR = '/tmp/pbf'
os.makedirs(OUT, exist_ok=True)
os.makedirs(PBF_DIR, exist_ok=True)

MAX_CELLS = 320000
MAX_TILES = 320
TERRITORY_CUT = {'MAR': 27.67}   # see scripts/precompute.mjs LAT_CUT
MAX_RING = 6          # 0.6 degrees, about 66 km
BLOCK = 2             # 2x2 cells per candidate site
MW_PER_KM2 = 10
VOLTAGE_FACTOR = {'hv': 0.95, 'mv': 0.6, 'lv': 0.35, 'unknown': 0.75}

NE = json.load(open(os.path.join(CACHE, 'naturalearth-110m.json')))

def geofabrik_index():
    path = '/tmp/gf.json'
    if not os.path.exists(path):
        urllib.request.urlretrieve('https://download.geofabrik.de/index-v1.json', path)
    d = json.load(open(path))
    out = {}
    for f in d['features']:
        iso2 = f['properties'].get('iso3166-1:alpha2')
        pbf = f['properties'].get('urls', {}).get('pbf')
        if isinstance(iso2, list):
            iso2 = iso2[0] if iso2 else None
        if iso2 and pbf:
            out[iso2] = pbf
    return out

GF = geofabrik_index()

def admin1_geometries(iso3):
    """Small countries are missing from the 110m country file; the 10m admin-1 file still has them."""
    path = '/tmp/a1_10m.geojson'
    if not os.path.exists(path):
        return []
    d = json.load(open(path))
    return [f['geometry'] for f in d['features'] if f['properties'].get('adm0_a3') == iso3]

# Natural Earth does not always use the ISO3 code a site URL uses.
NE_ALIASES = {'PSE': 'PSX', 'XKX': 'KOS'}


def country_meta(iso3):
    code = NE_ALIASES.get(iso3, iso3)
    feats = [f for f in NE['features'] if f['properties'].get('ADM0_A3') == code]
    if not feats:
        geoms = admin1_geometries(iso3)
        if not geoms:
            return None
        iso2 = None
        d = json.load(open('/tmp/a1_10m.geojson'))
        for f in d['features']:
            if f['properties'].get('adm0_a3') == iso3 and f['properties'].get('iso_a2'):
                iso2 = f['properties']['iso_a2']
                break
        minLon = minLat = 1e9; maxLon = maxLat = -1e9; rings = []
        for g in geoms:
            polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
            for poly in polys:
                for ring in poly:
                    rings.append(ring)
                    for lon, lat in ring:
                        minLon = min(minLon, lon); maxLon = max(maxLon, lon)
                        minLat = min(minLat, lat); maxLat = max(maxLat, lat)
        return {'iso3': iso3, 'iso2': iso2, 'bbox': (minLon, minLat, maxLon, maxLat), 'rings': rings, 'geometry': geoms}
    iso2 = feats[0]['properties'].get('ISO_A2')
    minLon = minLat = 1e9
    maxLon = maxLat = -1e9
    rings = []
    for f in feats:
        g = f['geometry']
        polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
        for poly in polys:
            for ring in poly:
                rings.append(ring)
                for lon, lat in ring:
                    minLon = min(minLon, lon); maxLon = max(maxLon, lon)
                    minLat = min(minLat, lat); maxLat = max(maxLat, lat)
    return {'iso3': iso3, 'iso2': iso2, 'bbox': (minLon, minLat, maxLon, maxLat), 'rings': rings, 'geometry': [f['geometry'] for f in feats]}

def download_pbf(iso3, iso2):
    url = GF.get(iso2)
    if not url:
        return None, 'no Geofabrik extract for this country'
    path = os.path.join(PBF_DIR, f'{iso3}.osm.pbf')
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return path, None
    # download to a .part and rename: a run that is killed mid-download used to leave a truncated
    # file that looked cached, and every later pass failed on it with 'unexpected EOF'
    part = path + '.part'
    try:
        urllib.request.urlretrieve(url, part)
        if os.path.getsize(part) < 1000:
            os.remove(part)
            return None, 'download was empty'
        os.replace(part, path)
        return path, None
    except Exception as e:
        if os.path.exists(part):
            os.remove(part)
        return None, f'download failed: {e}'

def extract_osm(path):
    """One pass over the extract: exclusion polygons, and grid/road/city points."""
    import osmium
    KINDS = {
        ('natural', 'water'): 'water', ('natural', 'wetland'): 'water', ('landuse', 'reservoir'): 'water',
        ('landuse', 'residential'): 'urban', ('landuse', 'industrial'): 'urban', ('landuse', 'commercial'): 'urban',
        ('landuse', 'retail'): 'urban', ('landuse', 'landfill'): 'urban', ('landuse', 'quarry'): 'excluded',
        ('boundary', 'protected_area'): 'protected', ('boundary', 'national_park'): 'protected',
        ('leisure', 'nature_reserve'): 'protected', ('aeroway', 'aerodrome'): 'excluded', ('military', 'danger_area'): 'excluded',
        ('landuse', 'farmland'): 'farmland', ('landuse', 'orchard'): 'farmland', ('landuse', 'vineyard'): 'farmland',
        # meadow and grass are grazing land, not cropland: counted as available since rule v2

    }
    GRID = {'line', 'minor_line', 'cable'}
    ROADS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'}
    CITIES = {'city', 'town'}
    excl, grid, subs, roads, cities = [], [], [], [], []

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

    class H(osmium.SimpleHandler):
        def __init__(self):
            super().__init__()
            self.t0 = time.time()
        def area(self, a):
            kind = None
            for (k, v), name in KINDS.items():
                if a.tags.get(k) == v:
                    kind = name
                    break
            if not kind:
                return
            rings = []
            for outer in a.outer_rings():
                pts = [(round(n.lon, 3), round(n.lat, 3)) for n in outer]
                if len(pts) >= 4:
                    rings.append(pts)
            if rings:
                excl.append({'kind': kind, 'rings': rings})
        def way(self, w):
            t = w.tags
            kind = None
            for (k, v), name in KINDS.items():
                if t.get(k) == v:
                    kind = name
                    break
            if kind and t.get('natural') != 'coastline':
                coords = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
                if len(coords) >= 4 and coords[0] == coords[-1]:
                    excl.append({'kind': kind, 'rings': [[(round(x, 3), round(y, 3)) for x, y in coords]]})
            p = w.tags.get('power')
            if p in GRID or p == 'substation':
                coords = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
                if len(coords) >= 2:
                    if p == 'substation':
                        subs.append((round(coords[0][0], 3), round(coords[0][1], 3), volts(w.tags.get('voltage'))))
                    else:
                        v = volts(w.tags.get('voltage'))
                        for pt in densify(coords):
                            grid.append((pt[0], pt[1], v))
            h = w.tags.get('highway')
            if h in ROADS:
                coords = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
                if len(coords) >= 2:
                    roads.extend(densify(coords, 0.06))
        def node(self, n):
            t = n.tags
            if t.get('power') == 'substation' and n.location.valid():
                subs.append((round(n.location.lon, 3), round(n.location.lat, 3), volts(t.get('voltage'))))
            if t.get('place') in CITIES and n.location.valid():
                cities.append((round(n.location.lon, 3), round(n.location.lat, 3)))

    h = H()
    # relations are skipped: they are the slow half of the pass, and the page already says the protected register is incomplete
    h.apply_file(path, locations=True)
    return excl, grid + subs, roads, cities

def tile_xy(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n)
    return x, y

def load_mosaic(bbox):
    z = 9
    for cand in range(9, 4, -1):
        x0, y0 = tile_xy(bbox[0], bbox[3], cand)
        x1, y1 = tile_xy(bbox[2], bbox[1], cand)
        if (x1 - x0 + 1) * (y1 - y0 + 1) <= MAX_TILES:
            z = cand
            break
    x0, y0 = tile_xy(bbox[0], bbox[3], z)
    x1, y1 = tile_xy(bbox[2], bbox[1], z)
    mosaic = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256), (0, 0, 0))
    got = 0
    for tx in range(x0, x1 + 1):
        for ty in range(y0, y1 + 1):
            path = f'/tmp/terrain/{z}_{tx}_{ty}.png'
            url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png'

            def fetch():
                # a killed run used to leave a half-written tile that looked cached and silently
                # blanked a whole tile of land, so tiles are downloaded to .part and renamed
                part = path + '.part'
                try:
                    urllib.request.urlretrieve(url, part)
                    os.replace(part, path)
                    return True
                except Exception:
                    if os.path.exists(part):
                        os.remove(part)
                    return False

            if not os.path.exists(path) and not fetch():
                continue
            try:
                mosaic.paste(Image.open(path).convert('RGB'), ((tx - x0) * 256, (ty - y0) * 256))
                got += 1
            except Exception:
                # an unreadable cached tile is discarded and fetched once more before giving up
                try:
                    os.remove(path)
                except OSError:
                    pass
                if fetch():
                    try:
                        mosaic.paste(Image.open(path).convert('RGB'), ((tx - x0) * 256, (ty - y0) * 256))
                        got += 1
                    except Exception:
                        pass
    needed = (x1 - x0 + 1) * (y1 - y0 + 1)
    return mosaic, z, x0, y0, got, needed

STAGE = '/tmp/stage'
os.makedirs(STAGE, exist_ok=True)

def stage_path(iso3):
    return os.path.join(STAGE, f'{iso3}.osm.json')


def write_stage(path, data):
    """Write the staged extract atomically: a run killed mid-write used to leave a half-written JSON
    that every later run then failed to parse."""
    tmp = path + '.tmp'
    with open(tmp, 'w') as fh:
        json.dump(data, fh)
    os.replace(tmp, path)

def stage_extract(iso3):
    """Stage the screens and the network for one country.

    The official extract is tried first: Overpass is shared, rate-limits by IP and has been refusing
    or timing out for whole runs, while Geofabrik's country extract is a file download we already know
    how to read. OSM_SOURCE=overpass forces the old route.
    """
    meta = country_meta(iso3)
    if not meta:
        return 'not in Natural Earth or admin-1'
    source = os.environ.get('OSM_SOURCE', 'auto')
    # a large extract is pre-reduced by pbf_screen_split.py into /tmp/screen/<ISO3>/small.osm.pbf
    halves = [os.path.join('/tmp/screen', iso3, f'stage-{h}.json') for h in ('west', 'east')]
    if all(os.path.exists(h) for h in halves):
        parts = [json.load(open(h)) for h in halves]
        combined = {k: sum((p[k] for p in parts), []) for k in ('excl', 'grid', 'roads', 'cities')}
        write_stage(stage_path(iso3), {**combined, 'source': 'Geofabrik extract, reduced in halves', 'failed_tiles': []})
        return None
    small = os.path.join('/tmp/screen', iso3, 'small.osm.pbf')
    if os.path.exists(small):
        excl, grid, roads, cities = extract_osm(small)
        if not grid and not roads:
            return 'reduced extract returned no grid or roads'
        write_stage(stage_path(iso3), {'excl': excl, 'grid': grid, 'roads': roads, 'cities': cities,
                                       'source': 'Geofabrik extract, reduced', 'failed_tiles': []})
        return None
    if source in ('auto', 'pbf'):
        path, err = download_pbf(iso3, meta.get('iso2'))
        if path:
            try:
                excl, grid, roads, cities = extract_osm(path)
                if not grid and not roads:
                    return 'extract returned no grid or roads'
                write_stage(stage_path(iso3), {'excl': excl, 'grid': grid, 'roads': roads, 'cities': cities,
                                               'source': 'Geofabrik extract', 'failed_tiles': []})
                return None
            except Exception as e:
                # a truncated extract fails the same way every time, so it is discarded here
                if 'EOF' in str(e) and os.path.exists(path):
                    os.remove(path)
                if source == 'pbf':
                    return f'extract pass failed: {e}'
        elif source == 'pbf':
            return err
    import overpass
    budget = float(os.environ.get('EXTRACT_BUDGET', '45'))
    data, failed = overpass.extract(meta['bbox'], cache_key=iso3, budget_s=budget)
    if failed:
        first = failed[0]
        return f'{len(failed)} of {len(failed) + 1} tiles still to fetch; first {first["tile"]}: {first["error"]}'
    if not data['grid'] and not data['roads']:
        return 'overpass returned nothing'
    data['failed_tiles'] = []
    write_stage(stage_path(iso3), data)
    return None

def wind_cells(minLon, minLat, maxLon, maxLat):
    """50 m wind speed at 0.5 x 0.625 degrees from the cached NASA POWER grid, so a parcel
    carries its own wind instead of inheriting the country average.
    NASA POWER writes these coordinates as [lat, lon, elevation], not [lon, lat]."""
    cells = []
    for la in range(int(math.floor(minLat / 10) * 10), int(maxLat) + 1, 10):
        for lo in range(int(math.floor(minLon / 10) * 10), int(maxLon) + 1, 10):
            path = os.path.join(CACHE, f'nasa-ws50-{la},{lo}.json')
            if not os.path.exists(path):
                continue
            for f in json.load(open(path)).get('features', []):
                clat, clon = f['geometry']['coordinates'][0], f['geometry']['coordinates'][1]
                v = f['properties']['parameter'].get('WS50M', {}).get('ANN')
                if isinstance(v, (int, float)) and v > -900:
                    cells.append((clon, clat, v))
    return cells

def tiles_for(iso3):
    """Fetch and report terrain coverage for one country without screening it."""
    meta = country_meta(iso3)
    if not meta:
        return f'{iso3}: not in Natural Earth'
    mosaic, z, x0, y0, got, needed = load_mosaic(meta['bbox'])
    return f'{iso3}: {got} of {needed} tiles at z{z}' + ('' if got == needed else '  <-- INCOMPLETE')


def write_status():
    """The site's screening status, written from the same data the gate uses: which countries carry
    parcel data, and which were refused for incomplete terrain coverage, with the tile counts."""
    published = []
    for f in sorted(os.listdir(OUT)):
        if not f.endswith('.json') or f == 'index.json' or f == 'status.json':
            continue
        try:
            d = json.load(open(os.path.join(OUT, f)))
        except Exception:
            continue
        cov = d.get('coverage') or {}
        published.append({'iso3': f[:-5], 'physical_share': cov.get('physical_share'),
                          'share': cov.get('share'), 'blocks': d.get('block_total'),
                          'tiles': (d.get('meta') or {}).get('tiles'),
                          'tiles_needed': (d.get('meta') or {}).get('tiles_needed')})
    held = []
    for f in sorted(glob.glob('/tmp/stage/*.held.json')):
        try:
            rec = json.load(open(f))
            rec.setdefault('code', 'terrain' if 'terrain' in str(rec.get('reason', '')) else 'no_parcel')
            held.append(rec)
        except Exception:
            continue
    payload = {'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
               'published': published, 'held_back': held}
    tmp = os.path.join(OUT, 'status.json.part')
    with open(tmp, 'w') as fh:
        json.dump(payload, fh, indent=1)
    os.replace(tmp, os.path.join(OUT, 'status.json'))
    return payload


def build(iso3, deadline):
    meta = country_meta(iso3)
    if not meta:
        return None, 'not in Natural Earth'
    if not os.path.exists(stage_path(iso3)):
        err = stage_extract(iso3)
        if err:
            return None, err
    try:
        staged = json.load(open(stage_path(iso3)))
    except Exception:
        # a half-written stage is worthless; drop it and stage again on the next run
        os.remove(stage_path(iso3))
        return None, 'staged extract was unreadable, removed'
    excl, grid, roads, cities = staged['excl'], staged['grid'], staged['roads'], staged['cities']

    minLon, minLat, maxLon, maxLat = meta['bbox']
    span_x, span_y = maxLon - minLon, maxLat - minLat
    # Small states need a finer grid or their whole territory is a handful of blocks; larger
    # countries keep the 2.2 km grid their published numbers were built with.
    box_area = span_x * span_y
    step = max(0.01 if box_area < 4 else 0.02, math.sqrt(box_area / MAX_CELLS))
    W = max(4, int(span_x / step)); H = max(4, int(span_y / step))
    def px(lon, lat):
        return ((lon - minLon) / step, (maxLat - lat) / step)

    land = Image.new('1', (W, H), 0)
    d = ImageDraw.Draw(land)
    for geom in meta['geometry']:
        polys = [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates'] if geom['type'] == 'MultiPolygon' else []
        for poly in polys:
            ring = [px(x, y) for x, y in poly[0]]
            if len(ring) >= 3:
                d.polygon(ring, fill=1)

    # Territory rules, identical to the ones the country score is built with in
    # scripts/precompute.mjs: Natural Earth's Morocco ring covers Western Sahara, so the land south of
    # the recognised border is not Morocco's to screen. Applied to the mask itself, so the denominator
    # (land cells) and the numerator (screened blocks) describe the same territory.
    cut = TERRITORY_CUT.get(iso3)
    if cut is not None:
        cut_j = int((maxLat - cut) / step) + 1
        if cut_j < H:
            d.rectangle([0, max(0, cut_j), W, H], fill=0)

    mask = Image.new('L', (W, H), 0)
    md = ImageDraw.Draw(mask)
    for feat in excl:
        for ring in feat['rings']:
            pts = [px(x, y) for x, y in ring]
            if len(pts) >= 3:
                md.polygon(pts, fill=255)

    mosaic, z, x0, y0, tiles, tiles_needed = load_mosaic(meta['bbox'])
    # A missing terrain tile must never read as unsuitable land: without it every cell in that tile is
    # skipped silently, which turns into a plausible-looking low percentage. Refuse to screen instead.
    if tiles < tiles_needed:
        return None, f'not screened: terrain coverage incomplete, {tiles} of {tiles_needed} tiles'
    def elev(lon, lat):
        n = 2 ** z
        xf = (lon + 180) / 360 * n
        yf = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
        pxx, pyy = int((xf - x0) * 256), int((yf - y0) * 256)
        if not (0 <= pxx < mosaic.width and 0 <= pyy < mosaic.height):
            return None
        r, g, b = mosaic.getpixel((pxx, pyy))
        return (r * 256 + g + b / 256) - 32768

    # NASA POWER one-degree cells
    solar = {}
    import glob
    for name in glob.glob(os.path.join(CACHE, 'nasa-sw-*.json')):
        try:
            tile = json.load(open(name))
        except Exception:
            continue
        for f in tile.get('features', []):
            lon, lat = f['geometry']['coordinates'][:2]
            v = f['properties']['parameter']['ALLSKY_SFC_SW_DWN'].get('ANN')
            if isinstance(v, (int, float)) and v > -900:
                solar[(math.floor(lon), math.floor(lat))] = v
    def solar_at(lon, lat):
        k = (math.floor(lon), math.floor(lat))
        if k in solar:
            return solar[k]
        best, bd = None, 9e9
        for (x, y), v in solar.items():
            dd = (x + 0.5 - lon) ** 2 + (y + 0.5 - lat) ** 2
            if dd < bd:
                bd, best = dd, v
        return best

    def bucket(points):
        b = {}
        for pt in points:
            key = (math.floor(pt[0] * 10), math.floor(pt[1] * 10))
            b.setdefault(key, []).append(pt)
        return b
    def nearest(buckets, lon, lat, max_ring=MAX_RING):
        bx, by = math.floor(lon * 10), math.floor(lat * 10)
        best = None; best_d = 9e9
        for r in range(0, max_ring + 1):
            for x in range(bx - r, bx + r + 1):
                for y in range(by - r, by + r + 1):
                    if r > 0 and abs(x - bx) != r and abs(y - by) != r:
                        continue
                    for pt in buckets.get((x, y), ()):
                        dx = (pt[0] - lon) * 111.32 * math.cos(math.radians(lat))
                        dy = (pt[1] - lat) * 110.54
                        dd = math.hypot(dx, dy)
                        if dd < best_d:
                            best_d, best = dd, pt
            if best is not None and best_d <= r * 11.1:
                break
        return (None, None) if best is None else (round(best_d, 1), best)
    def has_nearby(buckets, lon, lat, rings=MAX_RING):
        bx, by = math.floor(lon * 10), math.floor(lat * 10)
        for x in range(bx - rings, bx + rings + 1):
            for y in range(by - rings, by + rings + 1):
                if (x, y) in buckets:
                    return True
        return False

    def vclass(v):
        if v is None:
            return 'unknown'
        if v >= 220000:
            return 'hv'
        if v >= 66000:
            return 'mv'
        return 'lv'
    grid_b = {'hv': {}, 'mv': {}, 'lv': {}, 'unknown': {}}
    for pt in grid:
        grid_b[vclass(pt[2])].setdefault((math.floor(pt[0] * 10), math.floor(pt[1] * 10)), []).append(pt)
    road_b = bucket([(r[0], r[1]) for r in roads])
    city_b = bucket([(c[0], c[1]) for c in cities])

    def nearest_voltage(lon, lat):
        best = None
        for klass, b in grid_b.items():
            if not has_nearby(b, lon, lat):
                continue
            km, pt = nearest(b, lon, lat)
            if km is None:
                continue
            if best is None or km < best[0]:
                best = (km, klass, pt[2] if len(pt) > 2 else None)
        return best if best else (None, None, None)

    px_land, px_mask = land.load(), mask.load()
    ok = [[False] * W for _ in range(H)]
    for j in range(H):
        lat = maxLat - (j + 0.5) * step
        for i in range(W):
            if not px_land[i, j] or px_mask[i, j] > 0:
                continue
            lon = minLon + (i + 0.5) * step
            e = elev(lon, lat)
            if e is None:
                continue
            e2 = elev(lon + step, lat); e3 = elev(lon, lat + step)
            if e2 is None or e3 is None:
                continue
            dx = step * 111320 * math.cos(math.radians(lat)); dy = step * 110540
            if math.hypot((e2 - e) / dx, (e3 - e) / dy) * 100 > 5.0:
                continue
            ok[j][i] = True

    blocks = []
    phys_blocks = 0
    for j in range(0, H - BLOCK + 1, BLOCK):
        for i in range(0, W - BLOCK + 1, BLOCK):
            if not all(ok[j + dj][i + di] for dj in range(BLOCK) for di in range(BLOCK)):
                continue
            # counted before the connection test: this is the land that passes the physical screen
            # with no grid requirement, so a country with a thinly mapped grid can show both numbers
            phys_blocks += 1
            lon = minLon + (i + BLOCK / 2) * step
            lat = maxLat - (j + BLOCK / 2) * step
            ghi = solar_at(lon, lat)
            g_km, klass, kv = nearest_voltage(lon, lat)
            r_km, _ = nearest(road_b, lon, lat)
            # the nearest place is searched exactly, not inside a ring: a desert parcel 300 km from the
            # nearest town has that distance, and 'unavailable' is reserved for a country with no places
            c_km = None
            for c in cities:
                d = math.hypot((c[0] - lon) * 111.32 * math.cos(math.radians(lat)), (c[1] - lat) * 110.54)
                if c_km is None or d < c_km:
                    c_km = d
            c_km = None if c_km is None else round(c_km, 1)
            if g_km is None or r_km is None or not ghi:
                continue
            # the headline rule: land that passes the physical screen and is within reach of a mapped
            # line. A parcel further than the reach is not a candidate site, however good its resource.
            if g_km > MAX_RING * 0.1 * 111:
                continue
            penalty = round(g_km + r_km + 0.1 * (c_km or 0), 1)
            resource = max(0.0, min(1.0, (ghi - 4.5) / 3.0))
            score = round(100 * (0.6 * resource + 0.4 * math.exp(-penalty / 30) * VOLTAGE_FACTOR.get(klass, 0.75)), 1)
            blocks.append({
                'lon': round(lon, 3), 'lat': round(lat, 3),
                'area_km2': round(BLOCK * BLOCK * (step * 111.32) * (step * 110.54)),
                'ghi_daily': round(ghi, 2),
                'grid_km': g_km, 'grid_class': klass, 'grid_kv': (kv // 1000) if kv else None,
                'road_km': r_km, 'city_km': c_km, 'penalty': penalty, 'score': score,
            })
    blocks.sort(key=lambda b: -b['score'])
    wcells = wind_cells(minLon, minLat, maxLon, maxLat)
    if wcells:
        for b in blocks:
            best = None
            for wl, wt, wv in wcells:
                d = (wl - b['lon']) ** 2 + (wt - b['lat']) ** 2
                if best is None or d < best[0]:
                    best = (d, wv)
            b['wind_ms'] = best[1]
    land_cells = sum(1 for j in range(H) for i in range(W) if px_land[i, j])
    ok_cells = sum(1 for j in range(H) for i in range(W) if ok[j][i])

    world = json.load(open(os.path.join(ROOT, 'public', 'data', 'world.json')))
    shape = next((s for s in world['shapes'] if s['iso'] == iso3), None)
    payload = {
        'meta': {
            'country': iso3, 'grid_km': round(step * 111.32, 1),
            'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            'screen_rule': 'v2',
            'constraints': ['land', 'slope<=5%', 'osm water', 'osm urban', 'osm farmland (cropland); meadow and grass are not excluded by the cropland filter', 'osm other', 'osm protected (incomplete)'],
            'sources': {'land': 'Natural Earth 110m, public domain', 'slope': 'AWS Terrain Tiles (Mapzen terrarium), public',
                        'exclusions': 'OpenStreetMap via Geofabrik, ODbL', 'resource': 'NASA POWER climatology 2001-2025, 1 degree'},
            'terrain_zoom': z, 'tiles': tiles, 'tiles_needed': tiles_needed,
        },
        'coverage': {
            'land_cells': land_cells,
            # 1. land that passes the physical screen: terrain, exclusions, slope. No grid requirement.
            'physical_cells': phys_blocks * BLOCK * BLOCK,
            'physical_share': round(phys_blocks * BLOCK * BLOCK / land_cells * 100, 1) if land_cells else None,
            # 2. the same land, and within reach of a mapped transmission line. This is the headline.
            'suitable_cells': len(blocks) * BLOCK * BLOCK,
            'share': round(len(blocks) * BLOCK * BLOCK / land_cells * 100, 1) if land_cells else None,
            'grid_reach_km': round(MAX_RING * 0.1 * 111, 0),
        },
        'outline': {'path': shape['d'] if shape else None, 'width': world['width'], 'height': world['height']},
        'bbox': [minLon, minLat, maxLon, maxLat],
        'blocks': blocks[:400],
        'block_total': len(blocks),
    }
    json.dump(payload, open(os.path.join(OUT, f'{iso3}.json'), 'w'))
    return {'iso3': iso3, 'blocks': len(blocks), 'coverage': payload['coverage']['share'], 'grid_km': payload['meta']['grid_km']}, None

def update_index(entry):
    path = os.path.join(OUT, 'index.json')
    idx = json.load(open(path)) if os.path.exists(path) else {'meta': {}, 'countries': {}}
    idx['meta'] = {'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'method': 'land screening, 2 km class grid'}
    idx['countries'][entry['iso3']] = entry
    json.dump(idx, open(path, 'w'))

if __name__ == '__main__':
    deadline = time.time() + float(os.environ.get('BUILD_BUDGET', '1500'))
    args = sys.argv[1:]
    only = None
    if args and args[0].startswith('--only'):
        only = args[0].split('=')[1] if '=' in args[0] else args[1]
        args = args[1:] if '=' in sys.argv[1] else args[2:]
    if only == 'tiles':
        for iso in args:
            print(tiles_for(iso), flush=True)
        raise SystemExit(0)
    if only == 'extract':
        for iso in args:
            if time.time() > deadline:
                print(iso, 'skipped: budget'); break
            t0 = time.time()
            err = stage_extract(iso)
            print(iso, 'extract ok' if not err else f'extract failed: {err}', f'{round(time.time()-t0)}s', flush=True)
        raise SystemExit(0)
    todo = args
    done, failed = [], []
    for iso in todo:
        if time.time() > deadline:
            failed.append((iso, 'skipped: build budget exhausted'))
            continue
        t0 = time.time()
        print(f'--- {iso} ---', flush=True)
        try:
            res, err = build(iso, deadline)
        except Exception as e:
            res, err = None, f'error: {e}'
        if res:
            res['seconds'] = round(time.time() - t0)
            update_index(res)
            done.append(res)
            print(f'{iso}: ok blocks={res["blocks"]} coverage={res["coverage"]}% in {res["seconds"]}s', flush=True)
        else:
            # a country that did not build must never appear in the manifest: anything reading it
            # would mark the country as having parcel data it does not have
            failed.append((iso, err))
            if err and 'terrain coverage incomplete' in err:
                rec = {'iso3': iso, 'reason': err}
                json.dump(rec, open(f'/tmp/stage/{iso}.held.json', 'w'))
            print(f'{iso}: FAILED {err}', flush=True)
    write_status()
    print('done:', [d['iso3'] for d in done])
    print('failed:', failed)
