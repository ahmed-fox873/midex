"""Screen a very large country by cutting the reduced extract into two halves.

The whole-country reduction still exceeds a single call for Somalia (3.9 million referenced nodes).
Splitting by longitude halves the work, and a way belongs to the half its midpoint falls in, so every
way keeps all of its own nodes and only features that straddle the cut lose anything.

Usage:
  python3 pbf_screen_halves.py split ISO3 MIDLON
  python3 pbf_screen_halves.py nodes ISO3 CHUNK...
  python3 pbf_screen_halves.py merge ISO3 west|east
"""
import glob, json, os, sys, time

import numpy as np
import osmium

from pbf_screen_split import WORK, keep

HALVES = ('west', 'east')


def d(iso):
    p = os.path.join(WORK, iso)
    os.makedirs(p, exist_ok=True)
    return p


def split(iso, midlon):
    """Cut the reduced extract (nodes and ways together) into two halves by longitude."""
    t0 = time.time()
    midlon = float(midlon)
    small = os.path.join(d(iso), 'small.osm.pbf')
    refs = {h: set() for h in HALVES}
    writers = {h: osmium.SimpleWriter(os.path.join(d(iso), f'ways-{h}.osm.pbf')) for h in HALVES}
    counts = {h: 0 for h in HALVES}
    for obj in osmium.FileProcessor(small, osmium.osm.NODE | osmium.osm.WAY).with_locations():
        if not obj.is_way():
            continue
        lons = [n.lon for n in obj.nodes if n.location.valid()]
        if not lons:
            continue
        h = 'west' if (sum(lons) / len(lons)) < midlon else 'east'
        writers[h].add_way(obj)
        refs[h].update(nr.ref for nr in obj.nodes)
        counts[h] += 1
    for h in HALVES:
        writers[h].close()
        np.save(os.path.join(d(iso), f'refs-{h}.npy'), np.unique(np.asarray(sorted(refs[h]), dtype=np.int64)))
        print(h, 'ways', counts[h], 'refs', len(refs[h]), flush=True)
    # nodes go to every half that references them, so a way that crosses the cut still has its geometry
    ws = {h: osmium.SimpleWriter(os.path.join(d(iso), f'nodes-{h}.osm.pbf')) for h in HALVES}
    n = {h: 0 for h in HALVES}
    for obj in osmium.FileProcessor(small, osmium.osm.NODE):
        for h in HALVES:
            if obj.id in refs[h]:
                ws[h].add_node(obj)
                n[h] += 1
                break
    for h in HALVES:
        ws[h].close()
    print('nodes', n, 'in', round(time.time() - t0), 's', flush=True)


def nodes(iso, chunks):
    arrs = {h: np.load(os.path.join(d(iso), f'refs-{h}.npy')) for h in HALVES}
    for chunk in chunks:
        t0 = time.time()
        outs = {h: os.path.join(d(iso), os.path.basename(chunk).replace('.osm.pbf', f'-{h}-nodes.osm.pbf')) for h in HALVES}
        if all(os.path.exists(o) for o in outs.values()):
            print('have', os.path.basename(chunk), flush=True)
            continue
        ws = {h: osmium.SimpleWriter(outs[h]) for h in HALVES}
        n = {h: 0 for h in HALVES}
        for obj in osmium.FileProcessor(chunk, osmium.osm.NODE):
            for h in HALVES:
                arr = arrs[h]
                i = np.searchsorted(arr, obj.id)
                if i < arr.size and arr[i] == obj.id:
                    ws[h].add_node(obj)
                    n[h] += 1
                    break
        for h in HALVES:
            ws[h].close()
        print(os.path.basename(chunk), n, round(time.time() - t0), 's', flush=True)


def splitnodes(iso):
    """Re-partition the already-reduced node files by half, instead of re-reading the 165 MB extract."""
    t0 = time.time()
    arrs = {h: np.load(os.path.join(d(iso), f'refs-{h}.npy')) for h in HALVES}
    for f in sorted(glob.glob(os.path.join(d(iso), 'part-*-nodes.osm.pbf'))):
        outs = {h: f.replace('-nodes.osm.pbf', f'-{h}-nodes.osm.pbf') for h in HALVES}
        if all(os.path.exists(o) for o in outs.values()):
            continue
        ws = {h: osmium.SimpleWriter(outs[h]) for h in HALVES}
        n = {h: 0 for h in HALVES}
        for obj in osmium.FileProcessor(f, osmium.osm.NODE):
            for h in HALVES:
                arr = arrs[h]
                i = np.searchsorted(arr, obj.id)
                if i < arr.size and arr[i] == obj.id:
                    ws[h].add_node(obj)
                    n[h] += 1
                    break
        for h in HALVES:
            ws[h].close()
        print(os.path.basename(f), n, flush=True)
    print('splitnodes in', round(time.time() - t0), 's', flush=True)


def merge(iso, half):
    t0 = time.time()
    out = os.path.join(d(iso), f'small-{half}.osm.pbf')
    if os.path.exists(out):
        os.remove(out)
    w = osmium.SimpleWriter(out)
    # city and town points belong to neither half's way set; every half gets all of them so a cell near
    # the cut still finds the nearest place, and a parcel card never reads a blank city
    place_file = os.path.join(d(iso), 'places.osm.pbf')
    if os.path.exists(place_file):
        for obj in osmium.FileProcessor(place_file, osmium.osm.NODE):
            w.add_node(obj)
    for f in [os.path.join(d(iso), f'nodes-{half}.osm.pbf')] + sorted(glob.glob(os.path.join(d(iso), f'part-*-{half}-nodes.osm.pbf'))):
        for obj in osmium.FileProcessor(f, osmium.osm.NODE):
            w.add_node(obj)
    for obj in osmium.FileProcessor(os.path.join(d(iso), f'ways-{half}.osm.pbf'), osmium.osm.WAY):
        w.add_way(obj)
    w.close()
    print(half, 'merged', round(os.path.getsize(out) / 1e6, 1), 'MB', round(time.time() - t0), 's', flush=True)


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'split':
        split(sys.argv[2], sys.argv[3])
    elif cmd == 'nodes':
        nodes(sys.argv[2], sys.argv[3:])
    elif cmd == 'splitnodes':
        splitnodes(sys.argv[2])
    elif cmd == 'merge':
        merge(sys.argv[2], sys.argv[3])
