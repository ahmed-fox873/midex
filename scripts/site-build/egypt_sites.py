"""Candidate land parcels for solar in Egypt.

Every number here is derived from open data, and each constraint is labelled:
  land        Natural Earth 110m country polygon (public domain)
  slope       AWS Terrain Tiles (Mapzen terrarium, public), sampled at ~300 m and screened at 5%
  water/urban/other  OpenStreetMap via Geofabrik extract, ODbL
  protected   OpenStreetMap protected_area (INCOMPLETE for Egypt: the authoritative WDPA needs registration)
  resource    NASA POWER climatology 2001-2025, 1 degree cells (coarse, and stated as such)

The output is a screening, not a survey: 2 km cells, exclusions at OSM fidelity.
"""
import json, math, os, sys, urllib.request
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, '.cache')
OUT = os.path.join(ROOT, 'public', 'data', 'sites')
os.makedirs(OUT, exist_ok=True)

BBOX = (24.0, 22.0, 36.0, 32.0)   # Egypt
STEP = 0.02                        # ~2 km
W = int((BBOX[2] - BBOX[0]) / STEP)
H = int((BBOX[3] - BBOX[1]) / STEP)
print(f'grid {W}x{H} = {W*H} cells at ~{STEP*111:.0f} km')

def lonlat_to_px(lon, lat):
    return ((lon - BBOX[0]) / STEP, (BBOX[3] - lat) / STEP)

# ---------- land ----------
ne = json.load(open(os.path.join(CACHE, 'naturalearth-110m.json')))
egy = [f for f in ne['features'] if f['properties'].get('ADM0_A3') == 'EGY' or f['properties'].get('ISO_A3') == 'EGY']
land = Image.new('1', (W, H), 0)
d = ImageDraw.Draw(land)
def polys(geom):
    if geom['type'] == 'Polygon':
        return [geom['coordinates']]
    if geom['type'] == 'MultiPolygon':
        return geom['coordinates']
    return []
for f in egy:
    for poly in polys(f['geometry']):
        ring = [lonlat_to_px(x, y) for x, y in poly[0]]
        if len(ring) >= 3:
            d.polygon(ring, fill=1)
print('land cells:', sum(land.getdata()))

# ---------- exclusions from OSM ----------
excl = json.load(open('/tmp/egypt_exclusions.json'))
mask = Image.new('L', (W, H), 0)
md = ImageDraw.Draw(mask)
counts = {}
for feat in excl:
    for ring in feat['rings']:
        pts = [lonlat_to_px(x, y) for x, y in ring]
        if len(pts) >= 3:
            md.polygon(pts, fill=255)
            counts[feat['kind']] = counts.get(feat['kind'], 0) + 1
print('exclusion polygons drawn:', counts)

# ---------- elevation from terrarium tiles ----------
def tile_xy(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n)
    return x, y

Z = 9
x0, y0 = tile_xy(BBOX[0], BBOX[3], Z)
x1, y1 = tile_xy(BBOX[2], BBOX[1], Z)
tw, th = x1 - x0 + 1, y1 - y0 + 1
print(f'terrain tiles {tw}x{th} = {tw*th}')
mosaic = Image.new('RGB', (tw * 256, th * 256), (0, 0, 0))
got = 0
os.makedirs('/tmp/terrain', exist_ok=True)
for tx in range(x0, x1 + 1):
    for ty in range(y0, y1 + 1):
        path = f'/tmp/terrain/{Z}_{tx}_{ty}.png'
        if not os.path.exists(path):
            url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{tx}/{ty}.png'
            try:
                with urllib.request.urlopen(url, timeout=30) as r, open(path, 'wb') as fh:
                    fh.write(r.read())
            except Exception as e:
                continue
        try:
            img = Image.open(path).convert('RGB')
            mosaic.paste(img, ((tx - x0) * 256, (ty - y0) * 256))
            got += 1
        except Exception:
            pass
print('tiles fetched:', got)

def elev_at(lon, lat):
    n = 2 ** Z
    xf = (lon + 180) / 360 * n
    yf = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
    px = int((xf - x0) * 256)
    py = int((yf - y0) * 256)
    if not (0 <= px < mosaic.width and 0 <= py < mosaic.height):
        return None
    r, g, b = mosaic.getpixel((px, py))
    return (r * 256 + g + b / 256) - 32768

# ---------- solar resource, 1 degree ----------
solar = {}
import glob
for name in glob.glob(os.path.join(CACHE, 'nasa-sw-*.json')):
    tile = json.load(open(name))
    for f in tile.get('features', []):
        lon, lat = f['geometry']['coordinates'][:2]
        v = f['properties']['parameter']['ALLSKY_SFC_SW_DWN'].get('ANN')
        if isinstance(v, (int, float)) and v > -900:
            solar[(math.floor(lon), math.floor(lat))] = v

def solar_at(lon, lat):
    key = (math.floor(lon), math.floor(lat))
    if key in solar:
        return solar[key]
    best, bd = None, 9e9
    for (x, y), v in solar.items():
        dd = (x + 0.5 - lon) ** 2 + (y + 0.5 - lat) ** 2
        if dd < bd:
            bd, best = dd, v
    return best

# ---------- screen every cell ----------
px_land = land.load()
px_mask = mask.load()
ok = [[False] * W for _ in range(H)]
elev_cache = {}
slope_cache = {}
for j in range(H):
    lat = BBOX[3] - (j + 0.5) * STEP
    for i in range(W):
        if not px_land[i, j] or px_mask[i, j] > 0:
            continue
        lon = BBOX[0] + (i + 0.5) * STEP
        e = elev_at(lon, lat)
        if e is None:
            continue
        e2 = elev_at(lon + STEP, lat)
        e3 = elev_at(lon, lat + STEP)
        if e2 is None or e3 is None:
            continue
        dx = STEP * 111320 * math.cos(math.radians(lat))
        dy = STEP * 110540
        slope = math.hypot((e2 - e) / dx, (e3 - e) / dy) * 100
        if slope > 5.0:
            continue
        ok[j][i] = True

# ---------- access: grid, roads, demand ----------
access = json.load(open('/tmp/egypt_access.json'))

def bucket(points):
    b = {}
    for pt in points:
        lon, lat = (pt['lon'], pt['lat']) if isinstance(pt, dict) else pt
        key = (math.floor(lon * 10), math.floor(lat * 10))
        b.setdefault(key, []).append((lon, lat))
    return b

def nearest(buckets, lon, lat, max_ring=30):
    """Nearest sampled point, searching outward in 0.1 degree rings. Returns km, or None."""
    bx, by = math.floor(lon * 10), math.floor(lat * 10)
    best = None
    best_d = 9e9
    for r in range(0, max_ring + 1):
        for x in range(bx - r, bx + r + 1):
            for y in range(by - r, by + r + 1):
                if r > 0 and abs(x - bx) != r and abs(y - by) != r:
                    continue          # only the ring, not the filled square
                for pt in buckets.get((x, y), ()):
                    plon, plat = pt[0], pt[1]
                    dx = (plon - lon) * 111.32 * math.cos(math.radians(lat))
                    dy = (plat - lat) * 110.54
                    d = math.hypot(dx, dy)
                    if d < best_d:
                        best_d, best = d, pt
        if best is not None and best_d <= (r) * 11.1:
            break                     # nothing in an outer ring can be closer
    return (None, None) if best is None else (round(best_d, 1), best)

# grid features carry a voltage where OSM records one; the ranking uses the voltage, not just the distance
def voltage_buckets(points):
    """Split by tagged voltage. A feature with no voltage tag is UNKNOWN, not low voltage:
    the tag is missing, which says nothing about the line."""
    hv, mv, lv, unknown = {}, {}, {}, {}
    for lon, lat, v in points:
        key = (math.floor(lon * 10), math.floor(lat * 10))
        if v is None:
            target = unknown
        elif v >= 220000:
            target = hv
        elif v >= 66000:
            target = mv
        else:
            target = lv
        target.setdefault(key, []).append((lon, lat, v))
    return hv, mv, lv, unknown

hv_lines, mv_lines, lv_lines, unk_lines = voltage_buckets(access['grid'])
hv_subs, mv_subs, lv_subs, unk_subs = voltage_buckets(access['substations'])

def merge(a, b):
    out = {k: list(v) for k, v in a.items()}
    for k, v in b.items():
        out.setdefault(k, []).extend(v)
    return out

hv_b = merge(hv_lines, hv_subs)
mv_b = merge(mv_lines, mv_subs)
lv_b = merge(lv_lines, lv_subs)
unk_b = merge(unk_lines, unk_subs)
grid_b = merge(hv_b, merge(mv_b, lv_b))

def has_nearby(buckets, lon, lat, rings=6):
    bx, by = math.floor(lon * 10), math.floor(lat * 10)
    for x in range(bx - rings, bx + rings + 1):
        for y in range(by - rings, by + rings + 1):
            if (x, y) in buckets:
                return True
    return False

def nearest_voltage(lon, lat):
    """The nearest connection of any class within about 65 km, with its voltage where one is tagged."""
    best = None
    for buckets, klass in ((hv_b, 'hv'), (mv_b, 'mv'), (lv_b, 'lv'), (unk_b, 'unknown')):
        if not has_nearby(buckets, lon, lat):
            continue
        km, pt = nearest(buckets, lon, lat, max_ring=6)
        if km is None:
            continue
        if best is None or km < best[0]:
            best = (km, klass, pt[2] if len(pt) > 2 else None)
    return best if best else (None, None, None)

# unknown is deliberately neutral: a missing tag is missing information, not a low-voltage line
VOLTAGE_FACTOR = {'hv': 0.95, 'mv': 0.6, 'lv': 0.35, 'unknown': 0.75}
road_b = bucket(access['roads'])
city_b = bucket(access['cities'])

# ---------- contiguous parcels ----------
seen = [[False] * W for _ in range(H)]
parcels = []
for j in range(H):
    for i in range(W):
        if not ok[j][i] or seen[j][i]:
            continue
        stack = [(i, j)]
        seen[j][i] = True
        cells = []
        while stack:
            ci, cj = stack.pop()
            cells.append((ci, cj))
            for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                ni, nj = ci + di, cj + dj
                if 0 <= ni < W and 0 <= nj < H and ok[nj][ni] and not seen[nj][ni]:
                    seen[nj][ni] = True
                    stack.append((ni, nj))
        if len(cells) < 2:            # smaller than ~8 km2 is not a project
            continue
        lons = [BBOX[0] + (c[0] + 0.5) * STEP for c in cells]
        lats = [BBOX[3] - (c[1] + 0.5) * STEP for c in cells]
        clon = sum(lons) / len(lons)
        clat = sum(lats) / len(lats)
        ghi = solar_at(clon, clat)
        area = len(cells) * (STEP * 111.32) * (STEP * 110.54)
        parcels.append({
            'n': len(cells),
            'area_km2': round(area),
            'lon': round(clon, 3),
            'lat': round(clat, 3),
            'bbox': [round(min(lons), 3), round(min(lats), 3), round(max(lons), 3), round(max(lats), 3)],
            'ghi_daily': round(ghi, 2) if ghi else None,
        })

parcels.sort(key=lambda p: -p['area_km2'])
print('parcels found:', len(parcels), 'largest km2:', parcels[0]['area_km2'] if parcels else 0)

# A contiguous blob is not a project. Candidate sites are square blocks of 2x2 cells
# (about 16 km2, roughly 160 MW at 10 MW per km2), kept only where every cell inside passes.
BLOCK = 2
blocks = []
for j in range(0, H - BLOCK + 1, BLOCK):
    for i in range(0, W - BLOCK + 1, BLOCK):
        if all(ok[j + dj][i + di] for dj in range(BLOCK) for di in range(BLOCK)):
            lon = BBOX[0] + (i + BLOCK / 2) * STEP
            lat = BBOX[3] - (j + BLOCK / 2) * STEP
            ghi = solar_at(lon, lat)
            g_km, v_class, v_kv = nearest_voltage(lon, lat)
            r_km, _ = nearest(road_b, lon, lat, max_ring=6)
            c_km, _ = nearest(city_b, lon, lat, max_ring=20)
            # ranking is access first, because within one NASA cell the sunshine is identical:
            # grid connection dominates, then road access, then distance to a demand centre
            penalty = None if (g_km is None or r_km is None) else round(g_km + r_km + 0.1 * (c_km or 0), 1)
            # one transparent score: how good the sun is, and how cheap the connection is.
            # 60/40 is a judgement, stated on the page; both components are shown next to it.
            score = None
            if penalty is not None and ghi:
                resource = max(0.0, min(1.0, (ghi - 4.5) / (7.5 - 4.5)))
                access_f = math.exp(-penalty / 30) * VOLTAGE_FACTOR.get(v_class, 0.35)
                score = round(100 * (0.6 * resource + 0.4 * access_f), 1)
            blocks.append({
                'lon': round(lon, 3),
                'lat': round(lat, 3),
                'area_km2': round(BLOCK * BLOCK * (STEP * 111.32) * (STEP * 110.54)),
                'ghi_daily': round(ghi, 2) if ghi else None,
                'grid_km': g_km,
                'grid_class': v_class,
                'grid_kv': (v_kv // 1000) if v_kv else None,
                'road_km': r_km,
                'city_km': c_km,
                'penalty': penalty,
                'score': score,
            })
blocks = [b for b in blocks if b['penalty'] is not None and b['score'] is not None]
blocks.sort(key=lambda b: -b['score'])
print('candidate blocks:', len(blocks))

world = json.load(open(os.path.join(ROOT, 'public', 'data', 'world.json')))
egypt_shape = next((s for s in world['shapes'] if s['iso'] == 'EGY'), None)
land_cells = sum(1 for j in range(H) for i in range(W) if px_land[i, j])
ok_cells = sum(1 for j in range(H) for i in range(W) if ok[j][i])

payload = {
    'meta': {
        'country': 'EGY',
        'grid_km': round(STEP * 111.32, 1),
        'generated_at': __import__('datetime').datetime.utcnow().isoformat() + 'Z',
        'constraints': ['land', 'slope<=5%', 'osm water', 'osm urban', 'osm farmland', 'osm other', 'osm protected (incomplete)', 'ranked by grid, road and demand distance'],
        'sources': {
            'land': 'Natural Earth 110m, public domain',
            'slope': 'AWS Terrain Tiles (Mapzen terrarium), public',
            'exclusions': 'OpenStreetMap via Geofabrik, ODbL',
            'resource': 'NASA POWER climatology 2001-2025, 1 degree',
        },
    },
    'coverage': {'land_cells': land_cells, 'suitable_cells': ok_cells, 'share': round(ok_cells / land_cells * 100, 1) if land_cells else None},
    'outline': {'path': egypt_shape['d'] if egypt_shape else None, 'width': world['width'], 'height': world['height']},
    'bbox': [BBOX[0], BBOX[1], BBOX[2], BBOX[3]],
    'blocks': blocks[:400],
    'block_total': len(blocks),
    'parcels': parcels[:20],
}
json.dump(payload, open(os.path.join(OUT, 'EGY.json'), 'w'))
print('written', os.path.join(OUT, 'EGY.json'), os.path.getsize(os.path.join(OUT, 'EGY.json')) // 1024, 'KB')
