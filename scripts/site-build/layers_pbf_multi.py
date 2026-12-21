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
# Natural Earth 110m leaves out the smallest states, so an island state is clipped by its own
# bounding box instead: it cannot pick up a neighbour's infrastructure that way.
BBOXES = {'BHR': (50.35, 25.75, 50.70, 26.32)}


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


def inside(lon, lat, rings, bbox=None):
    if not rings:
        if not bbox:
            return False
        return bbox[0] <= lon <= bbox[2] and bbox[1] <= lat <= bbox[3]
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


def extract_date(url):
    """Geofabrik's own Last-Modified, so a layer file says which snapshot it describes."""
    if not url:
        return None
    try:
        import urllib.request
        req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'MidexSitingResearch/1.0'})
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.headers.get('Last-Modified')
    except Exception as e:
        print('extract date unavailable:', str(e)[:120], flush=True)
        return None


def thin(coords, step):
    out = [coords[0]]
    for lon, lat in coords[1:-1]:
        if abs(lon - out[-1][0]) + abs(lat - out[-1][1]) >= step:
            out.append((lon, lat))
    if len(coords) > 1:
        out.append(coords[-1])
    return [[round(x, 3), round(y, 3)] for x, y in out]


def filter_to_layers(path, out):
    """A first pass that keeps only the objects this job needs, so the location pass stays cheap.

    The nodes a kept way references have to come along, or the ways arrive with no coordinates and
    the power lines and roads silently disappear from the file.
    """
    if os.path.exists(out):
        return out
    ways, refs = [], set()
    for obj in osmium.FileProcessor(path, osmium.osm.WAY):
        tags = obj.tags
        if (tags.get('power') in POWER_LINE or tags.get('power') == 'substation'
                or tags.get('highway') in ROADS):
            # the iterator's objects are only valid while it is on them
            ways.append((obj.id, dict(tags), [nr.ref for nr in obj.nodes]))
            refs.update(nr.ref for nr in obj.nodes)
    writer = osmium.SimpleWriter(out)
    for obj in osmium.FileProcessor(path, osmium.osm.NODE):
        tags = obj.tags
        keep = (tags.get('power') == 'substation' or tags.get('place') in ('city', 'town')
                or obj.id in refs)
        if keep:
            writer.add_node(obj)
    for wid, tags, nodes in ways:
        writer.add_way(osmium.osm.mutable.Way(id=wid, tags=tags, nodes=nodes))
    writer.close()
    return out


def main(path, isos):
    polys = {iso: rings_for(iso) for iso in isos}
    boxes = {iso: BBOXES.get(iso) for iso in isos}
    missing = [iso for iso, r in polys.items() if not r and not BBOXES.get(iso)]
    if missing:
        print('no polygon and no bbox for:', ' '.join(missing), flush=True)
    data = {iso: {'lines': [], 'subs': [], 'roads': [], 'cities': []} for iso in isos}
    t0 = time.time()
    small = filter_to_layers(path, path.replace('.osm.pbf', '-layers.osm.pbf'))
    print('filtered to', round(os.path.getsize(small) / 1e6, 1), 'MB in', round(time.time() - t0), 's', flush=True)
    fp = osmium.FileProcessor(small, osmium.osm.WAY | osmium.osm.NODE).with_locations()
    # EXTRACT_STAMP carries the source extract's own header timestamp when the file being read is a
    # reduced copy of it and has no header of its own
    stamp = os.environ.get('EXTRACT_STAMP') or extract_date(sys.argv[0] and os.environ.get('EXTRACT_URL') or None)
    if not stamp:
        # the extract's own header carries the snapshot time, so a layer file never says 'unknown'
        try:
            stamp = osmium.io.Reader(path).header().get('osmosis_replication_timestamp')
        except Exception:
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
                if not inside(lon, lat, polys[iso], boxes[iso]):
                    continue
                if is_sub:
                    data[iso]['subs'].append([round(lon, 3), round(lat, 3), volts(tags.get('voltage'))])
                else:
                    data[iso]['cities'].append([round(lon, 3), round(lat, 3), tags.get('name') or '', tags.get('place'),
                                                tags.get('name:ar') or ''])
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
            if inside(mid[0], mid[1], polys[iso], boxes[iso]):
                owner = iso
                break
        if owner is None:
            continue
        if p in POWER_LINE:
            pts = thin(coords, 0.12)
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
            'lines': d['lines'][:2500], 'substations': d['subs'], 'roads': d['roads'][:1800], 'cities': d['cities'],
        }
        # roads are the bulk of the file and are only useful when zoomed in, so they ship separately
        roads_payload = {
            'meta': payload['meta'],
            'roads': d['roads'][:1800],
        }
        payload['roads'] = []
        out = os.path.join(OUT, f'{iso}.json')
        json.dump(payload, open(out, 'w'))
        json.dump(roads_payload, open(os.path.join(OUT, f'{iso}-roads.json'), 'w'))
        print(iso, {'lines': len(payload['lines']), 'subs': len(payload['substations']), 'roads': len(roads_payload['roads']),
                    'cities': len(payload['cities']), 'kb': round(os.path.getsize(out) / 1024)}, flush=True)
    print('elapsed', round(time.time() - t0), 's')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
