"""Merge one half of a split extract and run the screening pass over it.

Usage: python3 scripts/site-build/screen_half.py ISO3 west|east
Writes /tmp/screen/<ISO3>/stage-<half>.json; country_sites.py combines the halves.
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import country_sites as cs
import pbf_screen_halves as hv

iso, half = sys.argv[1], sys.argv[2]
hv.merge(iso, half)
small = os.path.join(hv.d(iso), f'small-{half}.osm.pbf')
excl, grid, roads, cities = cs.extract_osm(small)
out = os.path.join(hv.d(iso), f'stage-{half}.json')
cs.write_stage(out, {'excl': excl, 'grid': grid, 'roads': roads, 'cities': cities})
print(half, 'excl', len(excl), 'grid', len(grid), 'roads', len(roads), 'cities', len(cities), flush=True)
