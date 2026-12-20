"""Keep, from one chunk of an extract, only the nodes the filtered ways reference.

Usage: python3 scripts/site-build/gulf_nodes_chunk.py /tmp/gcc-chunks/part-000.osm.pbf
"""
import os, sys, time

import numpy as np
import osmium

REFS = '/tmp/gcc-refs.npy'


def main(path):
    t0 = time.time()
    arr = np.load(REFS)
    out = path.replace('.osm.pbf', '-nodes.osm.pbf')
    w = osmium.SimpleWriter(out)
    n = 0
    for obj in osmium.FileProcessor(path, osmium.osm.NODE):
        i = np.searchsorted(arr, obj.id)
        if i < arr.size and arr[i] == obj.id:
            w.add_node(obj)
            n += 1
    w.close()
    print(os.path.basename(out), n, round(time.time() - t0), 's', flush=True)


if __name__ == '__main__':
    for p in sys.argv[1:]:
        main(p)
