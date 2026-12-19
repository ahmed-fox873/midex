"""Add each parcel's own 50 m wind speed to a sites JSON that was built before the pipeline carried it.

Reads the cached NASA POWER grid (.cache/nasa-ws50-<lat>,<lon>.json, coordinates written as
[lat, lon, elevation]), so nothing is downloaded and no score changes.
Usage: python3 scripts/site-build/annotate_wind.py public/data/sites/EGY.json [...]
"""
import json, math, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, '.cache')

def cells(minLon, minLat, maxLon, maxLat):
    out = []
    for la in range(int(math.floor(minLat / 10) * 10), int(maxLat) + 1, 10):
        for lo in range(int(math.floor(minLon / 10) * 10), int(maxLon) + 1, 10):
            path = os.path.join(CACHE, f'nasa-ws50-{la},{lo}.json')
            if not os.path.exists(path):
                continue
            for f in json.load(open(path)).get('features', []):
                clat, clon = f['geometry']['coordinates'][0], f['geometry']['coordinates'][1]
                v = f['properties']['parameter'].get('WS50M', {}).get('ANN')
                if isinstance(v, (int, float)) and v > -900:
                    out.append((clon, clat, v))
    return out

for path in sys.argv[1:]:
    d = json.load(open(path))
    bbox = d.get('bbox') or []
    blocks = d.get('blocks') or []
    if not blocks:
        print(path, 'no blocks'); continue
    if len(bbox) == 4:
        cs = cells(bbox[0], bbox[1], bbox[2], bbox[3])
    else:
        lons = [b['lon'] for b in blocks]; lats = [b['lat'] for b in blocks]
        cs = cells(min(lons), min(lats), max(lons), max(lats))
    if not cs:
        print(path, 'no wind cells for its box'); continue
    added = 0
    for b in blocks:
        if 'wind_ms' in b:
            continue
        best = None
        for wl, wt, wv in cs:
            dist = (wl - b['lon']) ** 2 + (wt - b['lat']) ** 2
            if best is None or dist < best[0]:
                best = (dist, wv)
        b['wind_ms'] = best[1]
        added += 1
    json.dump(d, open(path, 'w'))
    print(path, 'wind added to', added, 'parcels, cells', len(cs))
