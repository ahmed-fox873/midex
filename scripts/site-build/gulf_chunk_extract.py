"""Keep only the layer objects (and the nodes they need) from one chunk of an extract.

Usage: python3 scripts/site-build/gulf_chunk_extract.py /tmp/gcc-chunks/part-000.osm.pbf
"""
import os, sys, time

import osmium

POWER_LINE = {'line', 'minor_line', 'cable'}
ROADS = {'motorway', 'trunk', 'primary', 'secondary'}


def keep(tags):
    return (tags.get('power') in POWER_LINE or tags.get('power') == 'substation'
            or tags.get('highway') in ROADS or tags.get('place') in ('city', 'town'))


def main(path):
    t0 = time.time()
    out = path.replace('.osm.pbf', '-small.osm.pbf')
    if os.path.exists(out):
        print(os.path.basename(out), 'exists', flush=True)
        return
    ways, refs = [], set()
    for obj in osmium.FileProcessor(path, osmium.osm.WAY):
        if not keep(obj.tags):
            continue
        ways.append(obj)
        refs.update(nr.ref for nr in obj.nodes)
    w = osmium.SimpleWriter(out)
    kept = 0
    for obj in osmium.FileProcessor(path, osmium.osm.NODE):
        if obj.id in refs:
            w.add_node(obj)
            kept += 1
    for way in ways:
        w.add_way(way)
    w.close()
    print(os.path.basename(out), 'ways', len(ways), 'nodes', kept,
          round(os.path.getsize(out) / 1e6, 1), 'MB', round(time.time() - t0), 's', flush=True)


if __name__ == '__main__':
    for p in sys.argv[1:]:
        main(p)
