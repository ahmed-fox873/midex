"""Publish the map layers from an official Geofabrik extract, without the Overpass API.

Same three layer types the score uses: power lines with their voltage, substations, the main road
network and the cities. Written with the extract date and ODbL attribution, because a layer file has
to say which snapshot of the world it describes.

Usage: python3 scripts/site-build/layers_pbf.py ISO3 /path/to/country-latest.osm.pbf
"""
import json, os, sys, time

import osmium

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'public', 'data', 'layers')
os.makedirs(OUT, exist_ok=True)

POWER_LINE = {'line', 'minor_line', 'cable'}
ROADS = {'motorway', 'trunk', 'primary', 'secondary'}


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
    out = [coords[0]]
    for lon, lat in coords[1:-1]:
        if abs(lon - out[-1][0]) + abs(lat - out[-1][1]) >= step:
            out.append((lon, lat))
    if len(coords) > 1:
        out.append(coords[-1])
    return [[round(x, 3), round(y, 3)] for x, y in out]


def extract_date(url):
    """Geofabrik's own Last-Modified, so a layer file can say which snapshot it describes."""
    try:
        import urllib.request
        req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'MidexSitingResearch/1.0'})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.headers.get('Last-Modified')
    except Exception:
        return None


def main(iso3, path, url=None):
    t0 = time.time()
    lines, subs, roads, cities = [], [], [], []
    fp = osmium.FileProcessor(path, osmium.osm.WAY | osmium.osm.NODE).with_locations()
    stamp = None
    try:
        stamp = fp.header().get('osmosis_replication_timestamp')
    except Exception:
        pass
    for obj in fp:
        tags = obj.tags
        if obj.is_node():
            if tags.get('power') == 'substation':
                subs.append([round(obj.location.lon, 3), round(obj.location.lat, 3), volts(tags.get('voltage'))])
            elif tags.get('place') in ('city', 'town'):
                cities.append([round(obj.location.lon, 3), round(obj.location.lat, 3), tags.get('name') or '', tags.get('place')])
            continue
        coords = [(n.location.lon, n.location.lat) for n in obj.nodes if n.location.valid()]
        if len(coords) < 2:
            if coords and tags.get('power') == 'substation':
                subs.append([round(coords[0][0], 3), round(coords[0][1], 3), volts(tags.get('voltage'))])
            continue
        p = tags.get('power')
        if p in POWER_LINE:
            pts = thin(coords, 0.05)
            if len(pts) >= 2:
                lines.append({'p': pts, 'v': volts(tags.get('voltage'))})
        elif p == 'substation':
            subs.append([round(coords[0][0], 3), round(coords[0][1], 3), volts(tags.get('voltage'))])
        elif tags.get('highway') in ROADS:
            pts = thin(coords, 0.08)
            if len(pts) >= 2:
                roads.append({'p': pts, 'k': tags.get('highway')})
    lines = lines[:4000]
    roads = roads[:3000]
    payload = {
        'meta': {
            'country': iso3,
            'source': 'OpenStreetMap via Geofabrik extract, ODbL',
            'extract': os.path.basename(path),
            'extract_date': stamp or (extract_date(url) if url else None) or 'unknown',
            'generated_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()),
        },
        'lines': lines, 'substations': subs, 'roads': roads, 'cities': cities,
    }
    out = os.path.join(OUT, f'{iso3}.json')
    with open(out, 'w') as fh:
        json.dump(payload, fh)
    print(iso3, {'lines': len(lines), 'subs': len(subs), 'roads': len(roads), 'cities': len(cities),
                 'kb': round(os.path.getsize(out) / 1024), 'extract_date': stamp}, f'{round(time.time()-t0)}s')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else None)
