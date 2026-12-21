# Data correctness audit

21 December 2026. The rule: every figure the site publishes is either computed from a named source
or quoted from one. Nothing is invented, and anything that is a modelling choice rather than a
measurement is labelled as a choice.

## Every published figure, its origin and where the site says so

| Figure on the site | Origin | Kind | Stated at |
| --- | --- | --- | --- |
| Daily irradiance, wind speed at 50 m | NASA POWER climatology 2001-2025, 1 degree and 0.5x0.625 grids | reanalysis (measured-model hybrid) | source chip on every page, method page |
| Solar and wind score 0-100 | Our anchors: annual insolation 1200-2400 kWh/m2 mapped to 0-100; wind 4-9 m/s mapped to 0-100 | modelling choice, disclosed | method page, "the anchors are a disclosed methodological choice, not a measurement" |
| Country score | Area-weighted best 25% of the cells inside the border | modelling choice, disclosed | method page and the note under every country figure |
| Parcel score | 60% resource + 40% access, access = exp(-penalty/30) x voltage factor | modelling choice, disclosed | candidate-land panel, method page |
| Land passing the physical screen (%) | Our screen: water, built-up, cropland, protected areas, slope over 5% excluded, from OSM and AWS Terrain | computed | candidate-land panel, method page |
| Land within reach of a mapped line (%) | Same land within 67 km of an OSM transmission line | computed | candidate-land panel, method page |
| Grid carbon intensity (g/kWh) | Ember Yearly Electricity Data, latest year | reported | source chip, method page |
| Fossil share of generation (%) | Ember generation mix, coal + gas + other fossil | reported | planner value panel |
| Installed cost, O&M, cost of capital, life | IRENA Renewable Power Generation Costs in 2025 and 2023 | reported, then computed | source chips, inputs printed under every cost |
| LCOE (USD/MWh) | Our LCOE formula over the IRENA inputs | computed | printed inputs and formula note |
| Annual energy (GWh) | Capacity x capacity factor x 8760 | computed | planner footnote |
| Capacity factor, solar | Irradiance x 0.80 performance ratio | assumption, disclosed | method page |
| Capacity factor, wind | Vestas V112-3.0 MW published curve, sheared to a 94 m hub, Rayleigh distribution | reported curve, computed result | method page |
| Fuel displaced (barrels, toe) | 40% fossil efficiency, 11.63 MWh thermal per toe, 7.33 barrels per toe | convention, disclosed | planner footnote |
| Avoided emissions (tCO2) | Annual GWh x (grid intensity - lifecycle footprint) | computed | planner footnote |
| Lifecycle footprint (g/kWh) | IPCC AR5 Annex III medians: 48 solar, 11 wind, 24 hydro | reported | source chip, planner footnote |
| Value of electricity displaced (USD) | Annual GWh x fossil share x benchmark | computed, benchmark disclosed | value panel, with the range and the midpoint rule |
| Benchmark (75 $/MWh) | Midpoint of IRENA's published 53-100 $/MWh range for new gas-fired generation | convention, disclosed | value panel, adjustable by the reader |
| Hydro share of electricity (%) | Ember | reported | map and country panels |
| Country names, regions | World Bank, CLDR; capitals from Wikidata with the QID stored | reported | method page, source list |
| Boundaries, areas | Natural Earth 1:110m and 1:10m admin-1 | reported | method page |
| Terrain, slope | AWS Terrain Tiles (Mapzen terrarium) | reported | source chip |

## Defects this pass found

1. The method page described the wind model as "a generic 3 MW IEC class II power curve ... and a
   100 m hub height". The code uses the published Vestas V112-3.0 MW curve, a 94 m hub and a
   one-seventh shear from 50 m. The page was wrong about the machine it uses. Corrected in both
   languages.
2. The About page still said cost "is being built and is not published yet", months of work after it
   was published. Replaced.
3. Two entries in the country list had no Arabic name and fell back to Latin on the Arabic page.

## Figures that are conventions, not measurements, and say so

The 40% fossil efficiency, the 11.63 MWh thermal per tonne of oil equivalent, the 7.33 barrels per
tonne, the 0.80 performance ratio and the 75 $/MWh benchmark are conventions. Each is printed beside
the figure it produces, and the benchmark is adjustable by the reader.

## What is not audited here

Whether a source's own number is right. Ember, IRENA and NASA POWER are quoted as published, with
their year and licence. Where two sources disagree, the site uses one and says which.
