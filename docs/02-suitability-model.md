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

## 2. Raw inputs per cell

| Input | Source field | Unit | Note |
|---|---|---|---|
| Solar resource | NASA `ALLSKY_SFC_SW_DWN.ANN` | kWh/m2/day | annual daily average, reanalysis |
| Wind resource | NASA `WS50M.ANN` | m/s | annual mean at 50 m |
| Air temperature | NASA `T2M.ANN` | C | stored, not scored in v1 |
| PV yield (planned) | Global Solar Atlas GIS layers | kWh/kWp/yr | simulated, licensed CC BY 4.0, not yet integrated |

Annual solar insolation is `H = ALLSKY_SFC_SW_DWN * 365.25` kWh/m2/year.

## 3. Solar score

The score is expressed on an equivalent PV yield so it can be read next to published yield figures:

```
H            = ALLSKY_SFC_SW_DWN * 365.25          kWh/m2/year
pvout_eq     = H * PR                              kWh/kWp/year, PR = 0.80 (stated assumption)
solar_score  = clamp( (pvout_eq - 800) / (2100 - 800) * 100 , 0 , 100 )
```

Anchors are a disclosed policy choice, not a measurement: 800 kWh/kWp/year is the bottom of what is built
commercially at all, and 2,100 is the top of the world's desert belt. Germany at roughly 1,220 kWh/m2/year
scores about 11, Egypt at 2,476 scores about 88. That ordering is the physical resource, not the market:
Germany's solar fleet exists because of policy, not because its irradiance is strong, and the interface says
so rather than hiding it behind a friendly number.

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

**Wind.** Modelled from the 50 m mean wind speed with a published, generic turbine model, not a guess
dressed as data:
- hub height 100 m, wind shear exponent 0.143 (the one-seventh power law), so `v100 = WS50M * (100/50)^0.143`;
- Rayleigh wind speed distribution at that mean;
- generic 3 MW IEC class II power curve: cut-in 3 m/s, rated power reached at 11.5 m/s, cut-out 25 m/s,
  cubic ramp between cut-in and rated;
- `CF_wind = integral of P(v) f(v) dv / 3 MW`, evaluated numerically on a 0.1 m/s grid.

The result is labelled "modelled capacity factor from NASA POWER mean wind speed" everywhere it appears,
and the site tells the user that a bankable yield needs on-site measurement.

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
4. confidence:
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
