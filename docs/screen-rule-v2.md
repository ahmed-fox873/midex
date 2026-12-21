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
| LBY | 48.1 | pending | — |
| MRT | 26.0 | 26.0 | 0.0 |
| OMN | 73.6 | 73.6 | 0.0 |
| PSE | 1.6 | 1.6 | 0.0 |
| QAT | 22.1 | pending | — |
| SEN | 18.3 | 18.3 | 0.0 |
| SYR | 42.4 | 42.4 | 0.0 |
| TGO | 18.7 | 18.7 | 0.0 |
| TUN | 45.8 | 46.3 | +0.5 |
| YEM | 34.4 | 34.4 | 0.0 |

Fifteen of twenty re-screened: only Tunisia (+0.5) and the UAE (+0.1) moved at all.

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
