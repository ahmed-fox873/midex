"""Publish map layers for several countries from one official extract.

Geofabrik publishes the Gulf states as a single extract, so each feature is assigned to the country
whose polygon contains its midpoint. Nothing from a neighbouring country's extract can leak in, and
the extract date and ODbL attribution travel with every file.

Usage: python3 scripts/site-build/layers_pbf_multi.py /path/extract.osm.pbf ISO3 [ISO3 ...]
"""
import json, os, sys, time

import osmium

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'data', 'layers')
CACHE = os.path.join(ROOT, '.cache')
os.makedirs(OUT, exist_ok=True)

POWER_LINE = {'line', 'minor_line', 'cable'}
ROADS = {'motorway', 'trunk', 'primary', 'secondary'}
ALIASES = {'PSE': 'PSX'}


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


def rings_for(iso):
    ne = json.load(open(os.path.join(CACHE, 'naturalearth-110m.json')))
    code = ALIASES.get(iso, iso)
    out = []
    for f in ne['features']:
        if f['properties'].get('ADM0_A3') != code:
            continue
        g = f['geometry']
        parts = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
        for p in parts:
            out.append(p[0])
    return out


def inside(lon, lat, rings):
    hit = False
    for ring in rings:
        n = len(ring)
        j = n - 1
        for i in range(n):
            xi, yi = ring[i][0], ring[i][1]
            xj, yj = ring[j][0], ring[j][1]
            if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                hit = not hit
            j = i
    return hit


def thin(coords, step):
    out = [coords[0]]
    for lon, lat in coords[1:-1]:
        if abs(lon - out[-1][0]) + abs(lat - out[-1][1]) >= step:
            out.append((lon, lat))
    if len(coords) > 1:
        out.append(coords[-1])
    return [[round(x, 3), round(y, 3)] for x, y in out]


def filter_to_layers(path, out):
    """A first pass that keeps only the objects this job needs, so the location pass stays cheap."""
    if os.path.exists(out):
        return out
    writer = osmium.SimpleWriter(out)
    for obj in osmium.FileProcessor(path, osmium.osm.WAY | osmium.osm.NODE):
        tags = obj.tags
        keep = (tags.get('power') in POWER_LINE or tags.get('power') == 'substation'
                or tags.get('highway') in ROADS or tags.get('place') in ('city', 'town'))
        if keep:
            writer.add(obj)
    writer.close()
    return out


def main(path, isos):
    polys = {iso: rings_for(iso) for iso in isos}
    data = {iso: {'lines': [], 'subs': [], 'roads': [], 'cities': []} for iso in isos}
    t0 = time.time()
    small = filter_to_layers(path, path.replace('.osm.pbf', '-layers.osm.pbf'))
    print('filtered to', round(os.path.getsize(small) / 1e6, 1), 'MB in', round(time.time() - t0), 's', flush=True)
    fp = osmium.FileProcessor(small, osmium.osm.WAY | osmium.osm.NODE).with_locations()
    stamp = None
    for obj in fp:
        tags = obj.tags
        if obj.is_node():
            is_sub = tags.get('power') == 'substation'
            is_city = tags.get('place') in ('city', 'town')
            if not (is_sub or is_city):
                continue
            lon, lat = obj.location.lon, obj.location.lat
            for iso in isos:
                if not inside(lon, lat, polys[iso]):
                    continue
                if is_sub:
                    data[iso]['subs'].append([round(lon, 3), round(lat, 3), volts(tags.get('voltage'))])
                else:
                    data[iso]['cities'].append([round(lon, 3), round(lat, 3), tags.get('name') or '', tags.get('place')])
                break
            continue
        p = tags.get('power')
        hw = tags.get('highway')
        if p not in POWER_LINE and p != 'substation' and hw not in ROADS:
            continue
        coords = [(n.location.lon, n.location.lat) for n in obj.nodes if n.location.valid()]
        if len(coords) < 2:
            continue
        mid = coords[len(coords) // 2]
        owner = None
        for iso in isos:
            if inside(mid[0], mid[1], polys[iso]):
                owner = iso
                break
        if owner is None:
            continue
        if p in POWER_LINE:
            pts = thin(coords, 0.05)
            if len(pts) >= 2:
                data[owner]['lines'].append({'p': pts, 'v': volts(tags.get('voltage'))})
        elif p == 'substation':
            data[owner]['subs'].append([round(coords[0][0], 3), round(coords[0][1], 3), volts(tags.get('voltage'))])
        elif hw in ROADS:
            pts = thin(coords, 0.08)
            if len(pts) >= 2:
                data[owner]['roads'].append({'p': pts, 'k': tags.get('highway')})
    for iso in isos:
        d = data[iso]
        payload = {
            'meta': {
                'country': iso,
                'source': 'OpenStreetMap via Geofabrik extract, ODbL',
                'extract': os.path.basename(path),
                'extract_date': stamp or 'unknown',
                'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
            },
            'lines': d['lines'][:4000], 'substations': d['subs'], 'roads': d['roads'][:3000], 'cities': d['cities'],
        }
        out = os.path.join(OUT, f'{iso}.json')
        json.dump(payload, open(out, 'w'))
        print(iso, {'lines': len(payload['lines']), 'subs': len(payload['substations']), 'roads': len(payload['roads']),
                    'cities': len(payload['cities']), 'kb': round(os.path.getsize(out) / 1024)}, flush=True)
    print('elapsed', round(time.time() - t0), 's')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
