"""Reduce a large country extract to the objects the land screening needs, in steps that each fit
inside a short call.

A 165 MB extract does not finish a location pass here, and cutting the file into chunks breaks every
way whose nodes sit in an earlier chunk. So: keep the ways, remember the nodes they reference, keep
those nodes per chunk, then merge into one small file that the screening pass can read in seconds.

Usage:
  python3 scripts/site-build/pbf_screen_split.py ways   ISO3
  python3 scripts/site-build/pbf_screen_split.py nodes  ISO3 CHUNK...
  python3 scripts/site-build/pbf_screen_split.py merge  ISO3
"""
import glob, json, os, sys, time

import numpy as np
import osmium

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PBF_DIR = '/tmp/pbf'
WORK = '/tmp/screen'

KINDS = {
    ('natural', 'water'), ('natural', 'wetland'), ('landuse', 'reservoir'),
    ('landuse', 'residential'), ('landuse', 'industrial'), ('landuse', 'commercial'),
    ('landuse', 'retail'), ('landuse', 'landfill'), ('landuse', 'quarry'),
    ('landuse', 'farmland'), ('landuse', 'orchard'), ('landuse', 'vineyard'),
    ('landuse', 'meadow'), ('landuse', 'grass'),
    ('boundary', 'protected_area'), ('boundary', 'national_park'),
    ('leisure', 'nature_reserve'), ('aeroway', 'aerodrome'), ('military', 'danger_area'),
}
GRID = {'line', 'minor_line', 'cable', 'substation'}
ROADS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary',
         'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'}


def keep(tags):
    if any(tags.get(k) == v for k, v in KINDS):
        return True
    if tags.get('power') in GRID:
        return True
    if tags.get('highway') in ROADS:
        return True
    return False


def paths(iso):
    d = os.path.join(WORK, iso)
    os.makedirs(d, exist_ok=True)
    return {
        'dir': d,
        'ways': os.path.join(d, 'ways.osm.pbf'),
        'refs': os.path.join(d, 'refs.npy'),
        'small': os.path.join(d, 'small.osm.pbf'),
    }


def ways(iso):
    t0 = time.time()
    p = paths(iso)
    refs, n = [], 0
    w = osmium.SimpleWriter(p['ways'])
    for obj in osmium.FileProcessor(os.path.join(PBF_DIR, f'{iso}.osm.pbf'), osmium.osm.WAY):
        if not keep(obj.tags):
            continue
        w.add_way(obj)
        refs.extend(nr.ref for nr in obj.nodes)
        n += 1
    w.close()
    arr = np.unique(np.asarray(refs, dtype=np.int64))
    np.save(p['refs'], arr)
    print('ways kept', n, 'refs', arr.size, round(time.time() - t0), 's', flush=True)


def nodes(iso, chunks):
    p = paths(iso)
    arr = np.load(p['refs'])
    for chunk in chunks:
        t0 = time.time()
        out = os.path.join(p['dir'], os.path.basename(chunk).replace('.osm.pbf', '-nodes.osm.pbf'))
        if os.path.exists(out):
            print('have', os.path.basename(out), flush=True)
            continue
        w = osmium.SimpleWriter(out)
        n = 0
        for obj in osmium.FileProcessor(chunk, osmium.osm.NODE):
            i = np.searchsorted(arr, obj.id)
            if i < arr.size and arr[i] == obj.id:
                w.add_node(obj)
                n += 1
        w.close()
        print(os.path.basename(out), n, round(time.time() - t0), 's', flush=True)


def places(iso, chunks):
    """Keep city and town points: the reduction otherwise carries only nodes that ways reference, and
    the parcel card then has no nearest city to name."""
    p = paths(iso)
    out = os.path.join(p['dir'], 'places.osm.pbf')
    if os.path.exists(out):
        print('have places', flush=True)
        return
    w = osmium.SimpleWriter(out)
    n = 0
    for chunk in chunks:
        for obj in osmium.FileProcessor(chunk, osmium.osm.NODE):
            if obj.tags.get('place') in ('city', 'town'):
                w.add_node(obj)
                n += 1
    w.close()
    print('places', n, flush=True)


def merge(iso):
    p = paths(iso)
    t0 = time.time()
    if os.path.exists(p['small']):
        os.remove(p['small'])
    w = osmium.SimpleWriter(p['small'])
    place_file = os.path.join(p['dir'], 'places.osm.pbf')
    if os.path.exists(place_file):
        for obj in osmium.FileProcessor(place_file, osmium.osm.NODE):
            w.add_node(obj)
    # every reduced node file counts, not only the part-* ones: a country reduced in a single chunk
    # writes <name>-nodes.osm.pbf, and merging without it produced a file whose ways had no geometry
    node_files = sorted(glob.glob(os.path.join(p['dir'], '*-nodes.osm.pbf')))
    if not node_files:
        raise SystemExit(f'no reduced node files in {p["dir"]}: refusing to write a geometry-free extract')
    for f in node_files:
        for obj in osmium.FileProcessor(f, osmium.osm.NODE):
            w.add_node(obj)
    for obj in osmium.FileProcessor(p['ways'], osmium.osm.WAY):
        w.add_way(obj)
    w.close()
    print('merged', round(os.path.getsize(p['small']) / 1e6, 1), 'MB', round(time.time() - t0), 's', flush=True)


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'ways':
        ways(sys.argv[2])
    elif cmd == 'nodes':
        nodes(sys.argv[2], sys.argv[3:])
    elif cmd == 'places':
        places(sys.argv[2], sys.argv[3:])
    elif cmd == 'merge':
        merge(sys.argv[2])
