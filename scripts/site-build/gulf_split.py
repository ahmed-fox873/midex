"""Split a big multi-country extract into one small file per country, in steps that each fit in a
short call: ways first, then the nodes those ways reference, then merge.

A single location pass over a 258 MB extract does not finish inside the call limit, and writing the
ways without their nodes gives a file that cannot be drawn. So the ways are filtered and their node
ids remembered, the nodes are filtered against that set, and the two small files are merged.

Usage: python3 scripts/site-build/gulf_split.py ways|nodes|merge /path/extract.osm.pbf
"""
import os, sys, time

import numpy as np
import osmium

POWER_LINE = {'line', 'minor_line', 'cable'}
ROADS = {'motorway', 'trunk', 'primary', 'secondary'}
WAYS = '/tmp/gcc-ways.osm.pbf'
NODES = '/tmp/gcc-nodes.osm.pbf'
REFS = '/tmp/gcc-refs.npy'
SMALL = '/tmp/gcc-small.osm.pbf'


def keep(tags):
    return (tags.get('power') in POWER_LINE or tags.get('power') == 'substation'
            or tags.get('highway') in ROADS or tags.get('place') in ('city', 'town'))


def ways(path):
    t0 = time.time()
    refs = []
    w = osmium.SimpleWriter(WAYS)
    n = 0
    for obj in osmium.FileProcessor(path, osmium.osm.WAY):
        if not keep(obj.tags):
            continue
        w.add_way(obj)
        refs.extend(nr.ref for nr in obj.nodes)
        n += 1
    w.close()
    arr = np.unique(np.asarray(refs, dtype=np.int64))
    np.save(REFS, arr)
    print('ways kept', n, 'unique refs', arr.size, 'in', round(time.time() - t0), 's', flush=True)


def nodes(path):
    t0 = time.time()
    arr = np.load(REFS)
    w = osmium.SimpleWriter(NODES)
    n = 0
    for obj in osmium.FileProcessor(path, osmium.osm.NODE):
        i = np.searchsorted(arr, obj.id)
        if i >= arr.size or arr[i] != obj.id:
            continue
        w.add_node(obj)
        n += 1
    w.close()
    print('nodes kept', n, 'in', round(time.time() - t0), 's', flush=True)


def merge(path):
    t0 = time.time()
    w = osmium.SimpleWriter(SMALL)
    for f in (NODES, WAYS):
        for obj in osmium.FileProcessor(f):
            if obj.is_node():
                w.add_node(obj)
            elif obj.is_way():
                w.add_way(obj)
    w.close()
    print('merged', round(os.path.getsize(SMALL) / 1e6, 1), 'MB in', round(time.time() - t0), 's', flush=True)


if __name__ == '__main__':
    {'ways': ways, 'nodes': nodes, 'merge': merge}[sys.argv[1]](sys.argv[2])
