# Screening rule v2: the cropland filter no longer takes meadow and grass

Decision (main, 20 Dec 2026): the farmland exclusion exists to keep solar off cropland that feeds
people. OSM documents `landuse=meadow` as land in active hay or grazing use, so passing our cropland
filter says only that the land is not cropland - not that it is unused, unclaimed, unrestricted or
free of a required local agreement. What we publish is about the filter: the screen excludes OSM
farmland (cropland), and meadow and grass are not excluded by that cropland filter.

Method: each country is re-screened from the source it was first built from, so the only change is the
rule. Re-screening Jordan from the Geofabrik extract instead moved it 62.5 -> 52.6, which is a source
difference, not the rule; from its own cached Overpass tiles it is unchanged at 62.5.

The working tree is reverted after each run, so the live site stays entirely on v1 until the sweep
finishes and one deploy publishes the lot.

| country | v1 % | v2 % | change |
| --- | --- | --- | --- |
| ARE | 42.8 | 42.9 | +0.1 |
| BEN | 29.5 | 29.5 | 0.0 |
| BHR | 7.8 | pending | — |
| DJI | 20.9 | 20.9 | 0.0 |
| EGY | 43.4 | pending | — |
| ERI | 6.2 | 6.2 | 0.0 |
| IRQ | 52.0 | 52.0 | 0.0 |
| JOR | 62.5 | 62.5 | 0.0 |
| KWT | 67.4 | pending | — |
| LBN | 2.0 | 2.0 | 0.0 |
| LBY | 48.1 | 48.3 | +0.2 |
| MRT | 26.0 | 26.0 | 0.0 |
| OMN | 73.6 | 73.6 | 0.0 |
| PSE | 1.6 | 1.6 | 0.0 |
| QAT | 22.1 | pending | — |
| SEN | 18.3 | 18.3 | 0.0 |
| SYR | 42.4 | 42.4 | 0.0 |
| TGO | 18.7 | 18.7 | 0.0 |
| TUN | 45.8 | 46.3 | +0.5 |
| YEM | 34.4 | 34.4 | 0.0 |

Sixteen of twenty re-screened: only Tunisia (+0.5), Libya (+0.2) and the UAE (+0.1) moved at all.

Pending and why:

- BHR, KWT, QAT: their Overpass tiles were never cached and the API is down, so they need the Gulf
  Geofabrik extract (258 MB) clipped to the country.
- EGY: its dedicated build reads a pre-extracted exclusion file whose kinds are already collapsed, so
  separating meadow from cropland needs a fresh 179 MB extract.
- SOM: re-screened through the halves route under v2 and it moved only 0.4 -> 0.5, so the meadow rule was
  not what was suppressing it. Exclusions are modest (123k water, 90k farmland, 58k urban polygons over
  91,650 land cells), so the loss is in the slope/terrain step: cells whose elevation lookup returns
  nothing are skipped silently. That is the next thing to isolate before Somalia is published. Somalia
  stays off the list.

## Terrain coverage is now a gate, not a silent skip

A missing or unreadable terrain tile used to blank a whole tile of land: every cell in it failed the
elevation lookup and was skipped, and the country published a plausible-looking low percentage. Two
things are fixed:

1. `build()` refuses to publish when terrain coverage is incomplete and returns
   `not screened: terrain coverage incomplete, X of Y tiles`. There is no partial number.
2. Tiles are downloaded to a `.part` file and renamed, and a cached tile that cannot be opened is
   deleted and fetched once more. The audit found exactly that case: `8_140_107.png` was 16,384 bytes
   of a killed download, unreadable, and it understated Libya.

## Tile audit of the twenty published countries

All twenty were checked with `--only=tiles`:

- 18 complete at the first pass.
- Libya: 131 of 132 (the unreadable tile above). Re-screened with complete tiles: 48.1 -> 48.3.
- Somalia: 314 of 315, same cause, now complete.

No other published country was built with a missing tile.

## Somalia is not a terrain case and not a meadow case

With complete tiles and rule v2 it still reads 0.5% (492 of 91,650 land cells). The cause is neither
terrain nor the cropland filter:

- exclusions cover 19.3% of the land (water 9.6, urban 7.9, cropland 10.0 points of overlap);
- sampled slopes pass on 97% of land cells;
- but a candidate block is dropped when no power line is within reach, and Somalia has 77 mapped
  transmission lines in the whole country.

So the number measures "land near a mapped power line", not "suitable land". That is a rule question
for main: keep such blocks with the grid marked unavailable, or state the rule on the page.

## The reach was a search bound, not a rule (corrected 21 Dec)

The headline number is supposed to be "land that passes the physical screen and is within reach of a
mapped line". The build searched outward for a line and kept a parcel if it found one anywhere inside
the search ring. That ring's outermost square reaches about 93 km on the diagonal, so parcels 68 to
94 km from a line were counted as within reach. Somalia was the visible case: 31 of 123 parcels sat
beyond 67 km and were inside the published 0.5.

Found by hand spot-checking parcels, not by reading the code. The fix applies the reach as a test on
the measured distance (`g_km > MAX_RING * 0.1 * 111` is rejected), so a parcel beyond reach is not a
candidate site, is not listed and is not counted. Every country was rebuilt from its own staged
extract, so source and rule are unchanged; only the second number moved, and the physical figure did
not move anywhere.

Physical / headline, before -> after: EGY 80.1/45.8 -> 41.7, LBY 91.3/48.3 -> 44.4, MRT 89.2/26.0 ->
21.8, YEM 53.3/34.4 -> 28.4, IRQ 62.3/52.0 -> 46.1, OMN 75.9/73.6 -> 71.6, ERI 34.5/6.2 -> 4.2,
BEN 32.8/29.5 -> 25.7, DJI 31.8/20.9 -> 17.0, SEN 19.6/18.3 -> 16.8, TGO 18.7/18.7 -> 17.7,
SYR 43.6/42.4 -> 41.1, TUN 48.6/46.3 -> 44.0, ARE 43.2/42.9 -> 41.7, JOR 63.0/62.5 -> 61.3,
SOM 62.0/0.5 -> 0.4. Unchanged (grid reaches all screened land): LBN 2.0, PSE 1.6, BHR 11.8,
KWT 80.2, QAT 46.5.

## Hand spot-check (scripts/site-build/spotcheck.py)

Separate code that re-reads the raw sources: land by vector point-in-polygon on the Natural Earth
polygon, exclusion areas by point-in-polygon on the reduced OSM extract, slope from the terrarium tile
by hand, and distance to the nearest mapped power-line segment. Eight parcels each in Tunisia and
Somalia, spread across the list rather than the top scorers. Result: all sixteen on land, inside no
excluded area, slope 0.09-3.42% against the 5% limit, line distance within 0.1 km of the published
value. Two tooling defects came out of it: the reduced-extract merge only globbed `part-*-nodes`
(so a single-chunk reduction produced ways with no geometry) and the layer writer could print
"unknown" as a source date for a reduced copy. Both fixed.
