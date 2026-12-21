"""Independent spot-check of published parcels.

This does not call the screening code. It re-reads the same raw sources with separate, deliberately
simple code and asks, for a handful of parcels the site publishes:

  land      is the point inside the country polygon (Natural Earth 110m, vector point-in-polygon)
  exclusions is the point inside a water, urban, farmland, protected or other excluded OSM area
  slope     what is the terrain gradient at the point, from the terrarium elevation tile
  grid      what is the distance to the nearest mapped power line, in km

Usage: python3 scripts/site-build/spotcheck.py ISO3 [ISO3 ...] [--n=6]
"""
import json, math, os, sys
import urllib.request

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, '.cache')
TERRAIN = '/tmp/terrain'
ALIASES = {'PSE': 'PSX'}

EXCL = {
    ('natural', 'water'): 'water', ('natural', 'wetland'): 'water', ('landuse', 'reservoir'): 'water',
    ('landuse', 'residential'): 'urban', ('landuse', 'industrial'): 'urban',
    ('landuse', 'commercial'): 'urban', ('landuse', 'retail'): 'urban', ('landuse', 'landfill'): 'urban',
    ('landuse', 'quarry'): 'other',
    ('boundary', 'protected_area'): 'protected', ('boundary', 'national_park'): 'protected',
    ('leisure', 'nature_reserve'): 'protected',
    ('aeroway', 'aerodrome'): 'other', ('military', 'danger_area'): 'other',
    ('landuse', 'farmland'): 'farmland', ('landuse', 'orchard'): 'farmland',
    ('landuse', 'vineyard'): 'farmland',
    # meadow and grass are grazing land, not cropland: not excluded under rule v2
}
POWER = {'line', 'minor_line', 'cable'}


def tile_xy(lon, lat, z):
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n)
    return x, y


def zoom_for(bbox, max_tiles=320):
    for z in range(9, 4, -1):
        x0, y0 = tile_xy(bbox[0], bbox[3], z)
        x1, y1 = tile_xy(bbox[2], bbox[1], z)
        if (x1 - x0 + 1) * (y1 - y0 + 1) <= max_tiles:
            return z
    return 5


_tiles = {}


def tile(z, tx, ty):
    key = (z, tx, ty)
    if key in _tiles:
        return _tiles[key]
    path = f'{TERRAIN}/{z}_{tx}_{ty}.png'
    if not os.path.exists(path):
        url = f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{tx}/{ty}.png'
        try:
            urllib.request.urlretrieve(url, path + '.part')
            os.replace(path + '.part', path)
        except Exception:
            if os.path.exists(path + '.part'):
                os.remove(path + '.part')
            _tiles[key] = None
            return None
    img = Image.open(path).convert('RGB')
    _tiles[key] = img
    return img


def elevation(lon, lat, z):
    """Terrarium encoding: metres = (R * 256 + G + B / 256) - 32768, read straight from the tile."""
    n = 2 ** z
    xf = (lon + 180) / 360 * n
    yf = (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
    tx, ty = int(xf), int(yf)
    img = tile(z, tx, ty)
    if img is None:
        return None
    px = min(255, max(0, int((xf - tx) * 256)))
    py = min(255, max(0, int((yf - ty) * 256)))
    r, g, b = img.getpixel((px, py))
    return (r * 256 + g + b / 256) - 32768


def slope_percent(lon, lat, z, step=0.01):
    e0 = elevation(lon, lat, z)
    e1 = elevation(lon + step, lat, z)
    e2 = elevation(lon, lat + step, z)
    if e0 is None or e1 is None or e2 is None:
        return None
    dx = step * 111320 * math.cos(math.radians(lat))
    dy = step * 110540
    return math.hypot((e1 - e0) / dx, (e2 - e0) / dy) * 100


def country_rings(iso):
    ne = json.load(open(os.path.join(CACHE, 'naturalearth-110m.json')))
    code = ALIASES.get(iso, iso)
    rings = []
    for f in ne['features']:
        if f['properties'].get('ADM0_A3') != code:
            continue
        g = f['geometry']
        parts = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
        for p in parts:
            rings.append(p[0])
    return rings


def in_ring(lon, lat, ring):
    hit = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            hit = not hit
        j = i
    return hit


def km(lon1, lat1, lon2, lat2):
    dx = (lon2 - lon1) * 111.32 * math.cos(math.radians((lat1 + lat2) / 2))
    dy = (lat2 - lat1) * 110.57
    return math.hypot(dx, dy)


def seg_km(lon, lat, a, b):
    """Distance from a point to a line segment, in km, on a local flat projection."""
    kx = 111.32 * math.cos(math.radians(lat))
    ky = 110.57
    ax, ay = (a[0] - lon) * kx, (a[1] - lat) * ky
    bx, by = (b[0] - lon) * kx, (b[1] - lat) * ky
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0 if L == 0 else max(0.0, min(1.0, -(ax * dx + ay * dy) / L))
    px, py = ax + t * dx, ay + t * dy
    return math.hypot(px, py)


def check(iso, n=6):
    import osmium
    site = json.load(open(os.path.join(ROOT, 'public', 'data', 'sites', f'{iso}.json')))
    blocks = site['blocks']
    meta = site['meta']
    small = f'/tmp/screen/{iso}/small.osm.pbf'
    if not os.path.exists(small):
        return None, f'no reduced extract at {small}'
    bbox = site['bbox']
    z = zoom_for(bbox)
    rings = country_rings(iso)

    # exclusion polygons and power-line segments, read straight from the reduced extract
    excl_polys, lines = [], []
    for obj in osmium.FileProcessor(small, osmium.osm.WAY | osmium.osm.NODE).with_locations():
        if not obj.is_way():
            continue
        tags = obj.tags
        pts = [(nd.location.lon, nd.location.lat) for nd in obj.nodes if nd.location.valid()]
        if len(pts) < 2:
            continue
        kind = None
        for (k, v), label in EXCL.items():
            if tags.get(k) == v:
                kind = label
                break
        if kind and len(pts) >= 4:
            excl_polys.append((obj.id, kind, pts))
        if tags.get('power') in POWER:
            lines.append((obj.id, pts))

    picks = sorted({0, n // 2, len(blocks) - 1} | {int(len(blocks) * i / n) for i in range(n)})
    rows = []
    for idx in picks:
        b = blocks[idx]
        lon, lat = b['lon'], b['lat']
        on_land = any(in_ring(lon, lat, r) for r in rings)
        hits = [(oid, kind) for oid, kind, pts in excl_polys if in_ring(lon, lat, pts)]
        s = slope_percent(lon, lat, z)
        g = min((seg_km(lon, lat, pts[i], pts[i + 1]) for oid, pts in lines for i in range(len(pts) - 1)),
                default=None)
        rows.append({
            'idx': idx, 'lon': lon, 'lat': lat,
            'published_grid_km': b.get('grid_km'), 'published_city_km': b.get('city_km'),
            'published_score': b.get('score'),
            'land': on_land, 'exclusions': hits, 'slope_pct': None if s is None else round(s, 2),
            'line_km': None if g is None else round(g, 1),
        })
    return {'iso3': iso, 'zoom': z, 'blocks': len(blocks), 'rows': rows}, None


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    n = 6
    for a in sys.argv[1:]:
        if a.startswith('--n='):
            n = int(a.split('=')[1])
    out = {}
    for iso in args:
        res, err = check(iso, n)
        if err:
            print(iso, 'FAILED', err, flush=True)
            continue
        out[iso] = res
        print(f"== {iso}  blocks={res['blocks']} zoom={res['zoom']}", flush=True)
        for r in res['rows']:
            print(f"  #{r['idx']:>3} {r['lat']:.3f},{r['lon']:.3f} land={r['land']} "
                  f"excl={r['exclusions'] or 'none'} slope={r['slope_pct']}% "
                  f"line={r['line_km']}km (published {r['published_grid_km']}) "
                  f"city={r['published_city_km']} score={r['published_score']}", flush=True)
    json.dump(out, open('/tmp/spotcheck.json', 'w'), indent=1)
    print('wrote /tmp/spotcheck.json', flush=True)
