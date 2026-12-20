"""Publish the map layers from tiles already fetched, without going back to the API.

The screening tiles store grid and road points in the order the ways were walked, so consecutive
points that are close together are rejoined into the polyline they came from. That is the same data
the score uses, drawn instead of described.

Usage: python3 scripts/site-build/layers_from_tiles.py ISO3 [ISO3 ...]
"""
import glob, json, os, sys, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, '.cache', 'overpass')
OUT = os.path.join(ROOT, 'public', 'data', 'layers')
os.makedirs(OUT, exist_ok=True)

LINE_GAP = 0.09   # a jump larger than this starts a new polyline
ROAD_GAP = 0.15


def thin(poly, step):
    out = [poly[0]]
    for pt in poly[1:-1]:
        if abs(pt[0] - out[-1][0]) + abs(pt[1] - out[-1][1]) >= step:
            out.append(pt)
    if len(poly) > 1 and poly[-1] != out[-1]:
        out.append(poly[-1])
    return out


def join(points, gap, keep_voltage=False):
    """Rebuild polylines from consecutive points, splitting where the way ends.
    With keep_voltage, each polyline carries the most common voltage tag along it."""
    out, cur = [], []
    def flush():
        if len(cur) >= 2:
            poly = [[round(x, 3), round(y, 3)] for x, y, *_ in cur]
            if keep_voltage:
                vals = [v for _, _, v, *_ in cur if v]
                v = max(set(vals), key=vals.count) if vals else None
                out.append({'p': poly, 'v': v})
            else:
                out.append(poly)
    for pt in points:
        if cur:
            plon, plat = cur[-1][0], cur[-1][1]
            if abs(pt[0] - plon) + abs(pt[1] - plat) > gap:
                flush()
                cur = []
        cur.append(tuple(pt))
    flush()
    return out


def build(iso):
    paths = [p for p in glob.glob(os.path.join(CACHE, f'{iso}-*.json')) if 'dense' not in p]
    if not paths:
        return None
    grid, roads, cities = [], [], []
    for p in sorted(paths):
        with open(p) as fh:
            d = json.load(fh)
        grid += d.get('grid') or []
        roads += d.get('roads') or []
        cities += d.get('cities') or []
    # a substation is a grid point that has a voltage tag; the lines carry the rest
    # an isolated grid point is a substation or a line end; the rest are vertices of a line
    subs = []
    for i, (lon, lat, v) in enumerate(grid):
        prev = grid[i - 1] if i else None
        nxt = grid[i + 1] if i + 1 < len(grid) else None
        far_prev = prev is None or abs(lon - prev[0]) + abs(lat - prev[1]) > LINE_GAP
        far_next = nxt is None or abs(lon - nxt[0]) + abs(lat - nxt[1]) > LINE_GAP
        if far_prev and far_next:
            subs.append([round(lon, 3), round(lat, 3), v])
        if len(subs) >= 1500:
            break

    lines = []
    for item in join(grid, LINE_GAP, keep_voltage=True):
        pts = thin(item['p'], 0.05)
        if len(pts) >= 2:
            lines.append({'p': pts, 'v': item['v']})
    lines = lines[:4000]
    road_polys = [thin(p, 0.08) for p in join(roads, ROAD_GAP)]
    road_polys = [p for p in road_polys if len(p) >= 2][:3000]
    payload = {
        'meta': {
            'country': iso,
            'source': 'OpenStreetMap via Overpass API, ODbL',
            'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            'derived_from': 'cached screening tiles',
        },
        'lines': lines,
        'substations': subs,
        'roads': [{'p': p, 'k': None} for p in road_polys],
        'cities': [[round(lon, 3), round(lat, 3), '', ''] for lon, lat in cities],
    }
    path = os.path.join(OUT, f'{iso}.json')
    with open(path, 'w') as fh:
        json.dump(payload, fh)
    return {'iso': iso, 'lines': len(lines), 'subs': len(subs), 'roads': len(road_polys), 'cities': len(cities),
            'kb': round(os.path.getsize(path) / 1024)}


if __name__ == '__main__':
    for iso in sys.argv[1:]:
        res = build(iso)
        print(iso, res if res else 'no cached tiles', flush=True)
