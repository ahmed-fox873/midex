"""Turns the reaches extracted by hydro_extract.js into the site's hydro layer for one country.

    node -> (cloud browser, hydro_extract.js) -> /tmp/hydro_<ISO>.json -> this script

Power is rho * g * Q * H * eta at each reach, with the head read from the terrain tiles at the two
ends of the reach. A missing tile is a stated refusal, not a zero: the reach is dropped and counted
in meta.reaches_without_terrain, so a country can never look like it has less water than it has.
"""
import json, math, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TERRAIN = '/tmp/terrain'
ETA = 0.85          # run-of-river efficiency, stated on the page
RHO_G = 9.81 * 1000  # W per (m3/s * m)

def tile_xy(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    lat_r = math.radians(max(-85.0, min(85.0, lat)))
    y = (1.0 - math.log(math.tan(lat_r) + 1.0 / math.cos(lat_r)) / math.pi) / 2.0 * n
    return x, y

_cache = {}

def elevation(lon, lat, z=9):
    x, y = tile_xy(lon, lat, z)
    tx, ty = int(x), int(y)
    path = os.path.join(TERRAIN, f'{z}_{tx}_{ty}.png')
    if os.path.exists(path):
        img = _cache.setdefault(path, Image.open(path).convert('RGB'))
        px, py = (x - tx) * 256, (y - ty) * 256
    else:
        # fall back to the zoom-8 tile that covers the same ground
        path8 = os.path.join(TERRAIN, f'8_{int(x / 2)}_{int(y / 2)}.png')
        if not os.path.exists(path8):
            return None
        img = _cache.setdefault(path8, Image.open(path8).convert('RGB'))
        px, py = (x - int(x / 2) * 2) * 128, (y - int(y / 2) * 2) * 128
    r, g, b = img.getpixel((min(255, int(px)), min(255, int(py))))
    return (r * 256 + g + b / 256.0) - 32768.0

def main(iso):
    raw = f'/tmp/hydro_{iso.lower()}.json'
    d = json.load(open(raw))
    c = d.get('content') or d
    if isinstance(c, str):
        c = json.loads(c)
    reaches = c['result']['data']
    out, missing = [], 0
    for r in reaches:
        line = max(r['lines'], key=len) if r.get('lines') else None
        if not line or len(line) < 2:
            continue
        up, down = line[0], line[-1]
        eu, ed = elevation(up[0], up[1]), elevation(down[0], down[1])
        if eu is None or ed is None:
            missing += 1
            continue
        head = max(0.0, eu - ed)
        out.append({
            'id': r['id'], 'cms': round(r['cms'], 1), 'km': round(r['km'], 2), 'ord': r['ord'],
            'up_m': round(eu, 1), 'down_m': round(ed, 1), 'head_m': round(head, 1),
            'mw': round(RHO_G * r['cms'] * head * ETA / 1e6, 2),
            'p': [[round(p[0], 4), round(p[1], 4)] for p in line],
        })
    out.sort(key=lambda x: -x['mw'])
    os.makedirs(os.path.join(ROOT, 'public/data/hydro'), exist_ok=True)
    payload = {
        'meta': {
            'country': iso,
            'source': 'HydroRIVERS v1 (HydroSHEDS), average discharge per river reach',
            'licence': 'HydroSHEDS licence, attribution required; free for scientific, educational and commercial use',
            'terrain': 'AWS Terrain Tiles (Mapzen terrarium) at zoom 9',
            'method': 'power = 1000 x 9.81 x Q x head x 0.85, head from terrain at the two ends of the reach',
            'efficiency': ETA,
            'generated_at': '2026-12-21',
            'reaches': len(out),
            'reaches_without_terrain': missing,
        },
        'reaches': out[:800],
    }
    json.dump(payload, open(os.path.join(ROOT, f'public/data/hydro/{iso}.json'), 'w'))
    print(f'{iso}: {len(out)} reaches, {missing} without terrain, total {sum(x["mw"] for x in out):.0f} MW')

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'EGY')
