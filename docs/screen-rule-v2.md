# Screening rule v2: the cropland filter no longer takes meadow and grass

Decision (main, 20 Dec 2026): the farmland exclusion exists to keep solar off cropland that feeds
people. OSM documents `landuse=meadow` as land in active hay or grazing use, so passing our cropland
filter says only that the land is not cropland - not that it is unused, unclaimed, unrestricted or
free of a required local agreement. The statement we publish is therefore about the filter, not about
the land: the screen excludes OSM farmland (cropland), and meadow and grass are not excluded by that
cropland filter. The rule stays global: every country is re-screened under it and the site is only
republished when all of them are on v2.

The working tree is reverted after each run, so the live site stays entirely on v1 until the sweep
finishes. Values below are the measured v2 output of each re-screen.

| country | v1 % | v2 % | change |
| --- | --- | --- | --- |
| ARE | 42.8 | pending | — |
| BEN | 29.5 | 29.5 | 0.0 |
| BHR | 7.8 | pending | — |
| DJI | 20.9 | pending | — |
| EGY | 43.4 | pending | — |
| ERI | 6.2 | 6.2 | 0.0 |
| IRQ | 52.0 | pending | — |
| JOR | 62.5 | pending | — |
| KWT | 67.4 | pending | — |
| LBN | 2.0 | pending | — |
| LBY | 48.1 | pending | — |
| MRT | 26.0 | 26.0 | 0.0 |
| OMN | 73.6 | pending | — |
| PSE | 1.6 | pending | — |
| QAT | 22.1 | pending | — |
| SEN | 18.3 | 18.3 | 0.0 |
| SYR | 42.4 | pending | — |
| TGO | 18.7 | 18.7 | 0.0 |
| TUN | 45.8 | 46.3 | +0.5 |
| YEM | 34.4 | pending | — |
