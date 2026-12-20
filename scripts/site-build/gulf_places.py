"""Collect the city and town nodes from chunks of an extract (they are nodes, so no location index
is needed), for the cities layer.

Usage: python3 scripts/site-build/gulf_places.py out.osm.pbf chunk1.osm.pbf [chunk2 ...]
"""
import sys, time

import osmium


def main(out, paths):
    t0 = time.time()
    w = osmium.SimpleWriter(out)
    n = 0
    for p in paths:
        for obj in osmium.FileProcessor(p, osmium.osm.NODE):
            if obj.tags.get('place') in ('city', 'town'):
                w.add_node(obj)
                n += 1
    w.close()
    print('places', n, round(time.time() - t0), 's', flush=True)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
