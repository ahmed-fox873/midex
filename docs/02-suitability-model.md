# Midex Renewable Energy resource screening model, version 1

The model turns open global resource data into a 0 to 100 suitability score for solar and for wind at every
land point, then aggregates that to countries. It is deliberately small and fully reproducible: every score
can be recomputed from the stored raw grid plus this document. Nothing in the output is a guess that is
presented as a measurement. Where we model something (capacity factor, for example), the page says it is
modelled and names the assumption.

## 1. Grid

- Source: NASA POWER regional climatology, 1 degree grid, climatology 2001 to 2025.
- Two pulls per grid tile, one parameter each (the API allows one parameter per request):
  `ALLSKY_SFC_SW_DWN` for solar and `WS50M` for wind at 50 m. `T2M` is stored for a later PV temperature
  derate.
- A cell is a 1 degree box with its centroid as the sample point. Cell ground area is
  `A = (111.32 km)^2 * cos(lat)`, so high-latitude cells count for what they actually are.
- Fill value `-999` means missing. A cell with a fill value is excluded from every statistic; it is never
  treated as zero.
- Land test: a cell is land if its centroid falls inside a Natural Earth 110m country polygon, and it is
  assigned that country's ISO3. Cells in no polygon (ocean, Antarctica) are dropped.
- Glaciated areas are excluded using Natural Earth's glaciated areas layer. An ice sheet is not a project
  site, and leaving Greenland at the top of the wind ranking would discredit the whole screen. Stated here
  as a choice, like the anchors.
- Ranking threshold: a country needs a sovereign state and at least 16 land cells to receive a rank. Below
  that it keeps its score, capacity factor and cell count, but is not ranked and shows "sample too small to
  rank", because a top quartile of two cells is not a national position.
- Territories are drawn in a neutral shade on the map, carry the tooltip "territory, not ranked", and are
  excluded from the ranking. The sovereign test is a state-like Natural Earth TYPE plus the sovereign
  matching the administered territory, with Western Sahara excluded by the territory decision above. This is
  needed because Natural Earth types are inconsistent: Kazakhstan is "Sovereignty", Israel is "Disputed",
  Greenland is "Country" while belonging to Denmark.

## 2. Raw inputs per cell

| Input | Source field | Unit | Note |
|---|---|---|---|
| Solar resource | NASA `ALLSKY_SFC_SW_DWN.ANN` | kWh/m2/day | annual daily average, reanalysis |
| Wind resource | NASA `WS50M.ANN` | m/s | annual mean at 50 m |
| Air temperature | NASA `T2M.ANN` | C | stored, not scored in v1 |
| PV yield (planned) | Global Solar Atlas GIS layers | kWh/kWp/yr | simulated, licensed CC BY 4.0, not yet integrated |

Annual solar insolation is `H = ALLSKY_SFC_SW_DWN * 365.25` kWh/m2/year.

## 3. Solar score

The score is a pure resource score: annual insolation mapped linearly onto 0 to 100. No performance ratio
is folded in, because the score is meant to measure the resource, not a PV assumption.

```
H            = ALLSKY_SFC_SW_DWN * 365.25          kWh/m2/year
solar_score  = clamp( (H - 1200) / (2400 - 1200) * 100 , 0 , 100 )
```

Anchors are a disclosed policy choice, not a measurement: 1,200 kWh/m2/year is the practical floor for
utility PV at high latitude and 2,400 is the top of the world's desert belt. Germany at about 1,220 scores
0.2, Denmark at about 1,190 scores 0.0, Egypt at about 2,476 scores 99.9. That ordering is the physical
resource, not the market: Germany's solar fleet exists because of policy, not because its irradiance is
strong, and the interface says so rather than hiding it behind a friendly number.

The performance ratio of 0.80 appears only where a capacity factor is needed, and is labelled there.

## 4. Wind score

```
wind_score = clamp( (WS50M - 4.0) / (9.0 - 4.0) * 100 , 0 , 100 )
```

Anchors, also disclosed: below about 4 m/s at 50 m, modern utility turbines spend most of the year below
cut-in and the site is not commercial; 9 m/s and above is a top-tier wind site. A cell at 6.5 m/s scores 50.

## 5. Capacity factor, the bridge from resource to money

Capacity factor is what turns a resource into cost and savings, so it is modelled explicitly.

**Solar.** `CF_solar = H * PR / 8760` with a performance ratio `PR = 0.80`, labelled as modelled. 0.80 is
the conventional mid-point for a modern utility plant and the page states it. When the Global Solar Atlas
layers are integrated, their simulated PVOUT replaces this estimate for covered points and is labelled
simulated, not measured.

**Wind.** Modelled with a named machine and its published power curve, identical in `src/lib/wind.ts`,
`scripts/precompute.mjs` and the scientific report:

- machine: **Vestas V112-3.0 MW**, rated 3.0 MW, rotor 112 m, hub height **94 m**;
- **published power curve**, tabulated: 3.0 m/s 23 kW, 4.0 130, 5.0 301, 6.0 557, 7.0 912, 8.0 1,377,
  9.0 1,954, 10.0 2,572, 11.0 3,000 kW (full table in `src/lib/wind.ts`), linear interpolation between
  points, zero below cut-in 3 m/s and above cut-out 25 m/s. Source: Open Energy Platform turbine library
  (ODbL 1.0), retrieved 19 December 2026;
- shear from 50 m to 94 m with the one-seventh power law, exponent 0.143;
- Rayleigh distribution at the sheared mean, integrated 0 to 40 m/s at 0.05 m/s steps.

A cubic ramp from cut-in to rated is **not** an acceptable substitute: at 6 m/s the published curve gives
557 kW where a cubic ramp gives about 114 kW, a factor of five, and it halves the capacity factor.

Validation: over 54,931 land cells (area weighted, ocean excluded) the model gives a land-average capacity
factor of **0.243 at an 84 m hub** and 0.255 at 100 m; the report's V112 figures are 0.245 and 0.251.

## 6. Country aggregation

For each country and each technology:

1. take every land cell assigned to that country with a valid value;
2. compute the cell score;
3. report four numbers:
   - `best_quartile_score`: area-weighted mean score of the top 25% of cells. This is the headline, because
     siting is about the best land, not the national average;
   - `median_score`: area-weighted median, the honest national picture;
   - `best_cell`: the coordinates and raw value of the highest scoring cell, so a user can go and look at it;
   - `cells`: the number of valid cells, and `coverage` = valid cells / land cells.
4. `cf_top_quartile`: the area-weighted capacity factor over that same top quartile of cells. This is the
   only capacity factor used for cost. `cf_all_cells` is kept as a labelled comparison and is never the
   LCOE input, because a national mean describes a country and siting is about the best land.
5. `top_quartile_cells`: how many cells the top quartile actually contains, so a country whose figure rests
   on two cells says so next to its number.
6. confidence:
   - `low` if fewer than 10 valid cells, or coverage under 0.5 (small or poorly covered countries);
   - `medium` if fewer than 40 valid cells;
   - `high` otherwise.
   A low-confidence score is still shown, with the badge, because hiding it would look like the country has
   no potential.

Ranking a country for solar uses `best_quartile_score` for solar, for wind the same for wind. There is no
combined single score, because a country can be world class for one technology and useless for the other,
and collapsing that into one number would hide the useful fact. The country page shows both, and a
`lead_technology` field names whichever is higher.

## 7. What the model does not claim

- It is **resource screening**, not site suitability and not build readiness. The distinction is the one in
  the NREL renewable energy potential framework: resource potential is the physical supply, technical
  potential subtracts land that cannot be used, terrain, grid access and other constraints, and economic
  potential subtracts cost and market conditions. v1 stops at the first step, on purpose.
- v1 has no land-use exclusions: protected areas, urban areas, water bodies, slope, grid distance and
  permitting are not in the score. The page states this next to every score, in both languages.
- Future work, in order of value: protected area and built-up land masks, slope from a digital elevation
  model, then distance to existing transmission. Each one needs its own open dataset and its own provenance.
- NASA POWER at 1 degree is a reanalysis product, roughly 50 km resolution. It smooths terrain, so it
  cannot see a ridge or a valley. It is the right tool for screening countries and the wrong tool for
  choosing a field.
- Site-level answers use Global Solar Atlas point data and, for wind, the modelled capacity factor, and both
  are labelled as such.

## 8. Versioning

Every score row stores `method_version` (v1 here), the grid date, the NASA api version (v2.10.2 at the time
of writing) and the climatology range (2001 to 2025). When anchors or the wind model change, the version
changes, and the old rows stay for comparison.

## 9. Validation checks run on 19 December 2026

**Two defects found and fixed in the wind model.** The first version of this model used a cubic ramp from
cut-in to rated instead of the published curve, and the validation harness averaged capacity factors over
every cached grid cell including ocean cells, where wind is stronger. The two errors nearly cancelled: the
cubic ramp alone gives about 0.11 over land, the ocean contamination alone lifts the mean to about 0.25, and
together they produced 0.252, which looked like agreement with the report but was not. The model now
interpolates the published curve and the harness filters to land and weights by cell area, giving 0.243 at
84 m. An independent reimplementation of the same specification gives 0.245, which is the agreement that
matters.

**Land area.** The country join is a point-in-polygon test of each 1 degree cell centroid against the
Natural Earth 110m polygon. Its implied land area is compared with the World Bank surface area indicator
(AG.SRF.TOTL.K2, 2024) as an independent check:

| Country | implied km2 | published km2 | ratio |
|---|---|---|---|
| Egypt | 996,862 | 1,001,450 | 1.00 |
| Turkey | 788,777 | 785,350 | 1.00 |
| Algeria | 2,351,508 | 2,381,740 | 0.99 |
| Kenya | 581,971 | 591,970 | 0.98 |
| Germany | 341,971 | 357,680 | 0.96 |
| India | 3,146,276 | 3,287,263 | 0.96 |
| Spain | 471,737 | 505,981 | 0.93 |
| Libya | 1,642,061 | 1,759,540 | 0.93 |
| Saudi Arabia | 1,919,414 | 2,149,690 | 0.89 |
| France | 652,388 | 606,410 | 1.08 |
| Italy | 326,383 | 302,070 | 1.08 |
| Morocco | 568,628 | 446,550 | 1.27 |

Ratios sit within the 12% you expect from a 1 degree grid, where a coastal cell counts its whole area even
when part of it is sea. Two outliers have known causes and are not join errors: Morocco's polygon in the
110m dataset includes Western Sahara (446,550 + 266,000 = 712,550, so the implied 568,628 is a partial
inclusion), and France's includes overseas departments. Both need an explicit decision before any ranking
uses them.

**Territory decisions, recorded openly.** Two boundaries needed an explicit choice, and both are applied in
`scripts/precompute.mjs` and re-checked in `scripts/verify-model.mjs`:

- **Morocco excludes Western Sahara.** Natural Earth's Morocco ring reaches south of the internationally
  recognised border at 27.67N without overlapping its separate Western Sahara feature, which inflated the
  implied area by 27% (568,628 km2 against 446,550). The join now cuts at 27.67N. After the cut the implied
  area is 377,686 km2, a ratio of 0.85, in line with the other countries. Western Sahara is not ranked as
  part of Morocco.
- **France is metropolitan France only.** Natural Earth folds French Guiana into the France feature as a
  separate polygon part. That part is dropped, so the implied area moves from 652,388 to 578,227 km2 against
  606,410 published, a ratio of 0.95. The overseas departments would be listed separately if they were ranked.

**Antimeridian.** The report's Fiji finding does not reproduce in the Natural Earth 110m dataset: the only
feature whose outer ring spans more than 180 degrees of longitude is Antarctica. The point-in-polygon test
still handles the case by testing lon, lon+360 and lon-360, so a future switch to a higher resolution
dataset cannot silently swallow a latitude row. Antarctica is excluded from all statistics.

## 10. Cost, and how it is checked

The site computes LCOE from named inputs rather than quoting one:

```
LCOE = (CAPEX + sum_t OPEX / (1+r)^t) / ( sum_t CF * 8760 / (1+r)^t )
```

- CAPEX: IRENA, *Renewable power generation costs in 2025* (July 2026), Figure S1, read from the rendered
  page because the text extraction has ambiguous column order. Solar PV 667 USD/kW, onshore wind 976 USD/kW,
  2025 USD.
- CF: the country's area-weighted top-quartile capacity factor from this model, not a global default.
- OPEX: IRENA Annex I tables, solar PV 18.2 USD/kW/yr OECD and 9.6 non-OECD, onshore wind 40 and 33.
- r: IRENA Table A1 real WACC default, 5% for OECD and China, 7.5% elsewhere, adjustable.
- Economic life 25 years for solar PV and wind.

The formula is checked against IRENA's own published LCOE at their global capacity factors before any
country figure is shown: 46.8 against their 44 USD/MWh for solar PV, and 34.6 against their 33 for onshore
wind, both within 2 USD/MWh. A country figure that disagrees with the report is therefore a data or
aggregation difference, not a formula difference.
