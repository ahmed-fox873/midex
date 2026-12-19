# TerraWatt data integration brief

Proven against the live endpoints on 19 December 2026, from this workspace, with real responses.
Every figure below came back from the service named next to it. Nothing here is estimated.

| Source | Gives us | Auth | Verified |
|---|---|---|---|
| NASA POWER | Solar irradiance and wind speed, every land point on Earth | none | yes |
| Global Solar Atlas (Solargis / World Bank) | PV yield, GHI, DNI, optimal tilt, temperature | none | yes, with a coverage caveat |
| Global Wind Atlas (DTU / World Bank) | Wind resource grids | unknown | no keyless endpoint found |
| Ember | Country grid carbon intensity and generation mix, 2010-2025 | none | yes |
| IRENA | Installed cost, O&M, economic life, WACC, LCOE benchmarks | PDF only | yes, from the published report |
| World Bank Open Data | Country reference list: ISO codes, region, income level, capital, centroid | none | yes |
| Natural Earth | Country polygons for gridded aggregation | none | yes |

---

## 1. NASA POWER, the global backbone

**Point climatology** (one location, four parameters, one call):

```
GET https://power.larc.nasa.gov/api/temporal/climatology/point
    ?parameters=ALLSKY_SFC_SW_DWN,WS10M,WS50M,T2M
    &community=RE&longitude=31.24&latitude=30.04&format=JSON
```

Response is GeoJSON: `properties.parameter.<PARAM>.{JAN..DEC,ANN}`.
Header carries `api.version` (v2.10.2), `sources` (MERRA2, SYN1DEG, POWER) and
`range: "25-year ... Climatologies (January 2001 - December 2025)"`, plus `header.start` 20010101 and
`header.end` 20251231. Fill value is -999 and must be treated as missing, never as a number.

Verified across ten points from 64N to 54S. Annual means:

| Point | ALLSKY_SFC_SW_DWN kWh/m2/day | WS10M m/s | WS50M m/s | T2M C | latency |
|---|---|---|---|---|---|
| Cairo, EG | 5.71 | 4.04 | 5.75 | 21.8 | 267 ms |
| Reykjavik, IS | 2.26 | 5.25 | 7.13 | 4.6 | 230 ms |
| Nairobi, KE | 5.79 | 4.29 | 5.70 | 20.1 | 229 ms |
| Santiago, CL | 5.42 | 2.74 | 3.15 | 15.3 | 222 ms |
| Perth, AU | 5.54 | 6.29 | 7.55 | 19.1 | 196 ms |
| Tokyo, JP | 3.89 | 4.06 | 5.88 | 15.6 | 207 ms |
| Anchorage, US | 2.54 | 2.76 | 3.88 | 1.9 | 199 ms |
| Ushuaia, AR | 2.64 | 6.74 | 8.85 | 3.5 | 231 ms |
| Singapore, SG | 4.59 | 2.80 | 3.96 | 27.1 | 250 ms |
| Mumbai, IN | 5.29 | 3.59 | 4.95 | 26.8 | 221 ms |

**Regional climatology** (this is the important one for gridded data):

```
GET https://power.larc.nasa.gov/api/temporal/climatology/regional
    ?parameters=ALLSKY_SFC_SW_DWN&community=RE
    &latitude-min=22&latitude-max=32&longitude-min=25&longitude-max=35&format=JSON
```

Returns a GeoJSON `FeatureCollection` on a 1 degree grid: a 10x10 degree box gave 100 features, 30 KB,
in 0.22 s. Each feature is `{geometry: Point [lon, lat, elevation], properties.parameter.<PARAM>.{...ANN}}`.
Two limits found by testing:
- exactly **one parameter per request** (two returns HTTP 422, "A maximum of 1 parameters are can currently be requested in one submission");
- the grid is fixed at 1 degree, which is the right resolution for country screening, not for a single field.

Consequence for the build: a global 1 degree pull is about 1,300 requests (solar plus wind) at roughly
0.25 s each, which is a 10 to 15 minute offline job, run weekly, not a request a visitor ever waits for.

No key, no rate-limit headers returned. We still pace bulk pulls at one request per second and cache
everything, because an undocumented cap can appear at any time.

## 2. Global Solar Atlas, enrichment where it covers

```
GET https://api.globalsolaratlas.info/data/lta?loc=30.04,31.24
```

`annual.data` carries `PVOUT_csi` (specific PV yield, kWh/kWp/year), `GHI`, `DNI`, `DIF`, `GTI_opta`,
`OPTA` (optimal tilt) and `TEMP`. `annual.metadata` carries the data version (1.7), the layer period
("to 2025") and an update date (2026-04-01). Latency 0.35 to 0.95 s. No key.

Verified: Cairo PVOUT 1805.8 kWh/kWp/yr, GHI 2105, DNI 2048, tilt 26, temp 21.8.
Singapore 1286.9, Tokyo 1372.8, Ushuaia 927.8.

**Coverage caveat, found by testing:** Iceland (64.15N) returns only `TEMP`, with no PVOUT, GHI or DNI,
while 64N at longitude 10 returns a full set and 66N returns only TEMP. Coverage is masked by satellite
region, not by latitude. Every call must test for `PVOUT_csi` and fall back to NASA POWER when it is absent.
Never treat a missing PVOUT as zero.

## 3. Global Wind Atlas, not reachable with a keyless API today

Tried and failed, all returning 404 or 400:
`api.globalwindatlas.info/data/lta`, `api.globalwindatlas.info/v2/lta`,
`wps.globalwindatlas.info/?service=WPS&request=GetCapabilities`, `wps.globalwindatlas.info/wps`,
`globalwindatlas.info/api/lta`.

The OGC WPS service that third-party API catalogs still list is not there any more. Conclusion: wind comes
from NASA POWER (`WS10M`, `WS50M`) and GWA stays a possible enrichment if we later find a documented
route or ask them. We will not scrape their site.

## 4. Ember, grid carbon intensity by country

The old public bucket `storage.googleapis.com/emb-prod-bkt-publicdata/.../yearly_full_release_long_format.csv`
now returns a 320 byte notice pointing to the new location. The live file is:

```
GET https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv
```

16,149,413 bytes, 104,170 rows, 24 columns, 1.4 s. Columns we use: `Area`, `ISO 3 code`, `Year`,
`Area type`, `Electricity source`, `Generation (TWh)`, `Share of generation (%)`, `Emissions (MtCO2e)`,
`Emissions intensity (gCO2e/kWh)`.

Two traps found by testing, both of which silently produce an empty dataset:
- `Area type` is **"Country or economy"**, not "Country";
- the CSV quotes fields that contain commas, so a naive `split(",")` shifts every column after `Area` for
  those rows. It needs a real CSV parser.

Parsed result: 209 countries, 2010 to 2025, per country per year the full generation mix plus emissions.
Spot checks from the parsed file:

| Country | Latest year | Solar | Wind | Hydro | Nuclear | Gas | Coal | Renewables |
|---|---|---|---|---|---|---|---|---|
| Egypt | 2025 | 3.53% | 4.11% | 6.14% | 0% | 76.33% | 0% | 13.78% |
| Germany | 2025 | 18.05% | 26.61% | 3.68% | 0% | 16.80% | 20.98% | 58.46% |
| France | 2025 | 5.57% | 8.83% | 10.35% | 68.26% | 3.00% | 0.30% | 26.64% |
| Norway | 2025 | 0.45% | 8.42% | 89.90% | 0% | 0.58% | 0% | 99.00% |
| India | 2025 | 9.85% | 4.97% | 8.52% | 2.57% | 2.29% | 69.96% | 24.56% |
| Kenya | 2025 | 12.60% | 15.17% | 19.16% | 0% | 0% | 0% | 90.86% |

Emissions intensity sits on the "Total generation" row and is empty for some of the newest partial-year
rows, so the loader must take the latest year that actually has a value and show that year on the page.

## 5. IRENA, the cost anchor, no API

Source: *Renewable Power Generation Costs in 2023*, IRENA, published September 2024,
`https://www.irena.org/-/media/Files/IRENA/Agency/Publication/2024/Sep/IRENA_Renewable_power_generation_costs_in_2023.pdf`
(47 MB, 214 pages). There is no public API for these tables; we read the report and cite it.

Table S1, global weighted averages for projects commissioned in 2023, in 2023 USD:

| Technology | Total installed cost USD/kW | Capacity factor | LCOE USD/kWh |
|---|---|---|---|
| Solar PV | 758 | 16% | 0.044 |
| Onshore wind | 1,160 | 36% | 0.033 |
| Offshore wind | 2,800 | 41% | 0.075 |
| CSP | 6,589 | 55% | 0.117 |
| Hydropower | 2,806 | 53% | 0.057 |
| Bioenergy | 2,730 | 72% | 0.072 |
| Geothermal | 4,589 | 82% | 0.071 |

Table A1, standardised assumptions: economic life 25 years for wind, solar PV, CSP and geothermal,
30 for hydropower, 20 for biomass. Real WACC 7.5% falling to 5% by 2020 for OECD and China, 10% falling
to 7.5% for the rest of the world. Since 2022 IRENA uses country-specific WACC from its benchmark tool
for 100 countries; that tool's values are not published as open data, so the site uses the documented
regional default and lets the visitor change it.

Table A3, onshore wind O&M, 2023 USD/kW/year: Sweden 40, Ireland 33, Germany 47, Denmark 35,
United States 40, Norway 39, Japan 88, Brazil 26, Canada 35, Mexico 43, Spain 25, United Kingdom 36,
France 46, China 26, India 20, Australia 34, other OECD 40, other non-OECD 33.
Table A4, solar PV O&M: 18.2 USD/kW/year in OECD and 9.6 in non-OECD for the latest listed
commissioning year, with the full 2010 to 2020 series in the report.

So the cost figure on the site is a computed LCOE with named inputs, not a scraped number:
`LCOE = (CAPEX + sum(OPEX_t / (1+r)^t)) / sum(E_t / (1+r)^t)`, with CAPEX from IRENA Table S1,
OPEX from Table A3 or A4 by country, `r` from Table A1 or the visitor, and `E_t` from the real capacity
factor at that location, which comes from GSA PVOUT for solar and NASA POWER wind speed for wind.

## 6. World Bank country reference

```
GET https://api.worldbank.org/v2/country?format=json&per_page=400
```

Returns `[meta, rows]`, 296 rows, of which **217** are economies once `region.value == "Aggregates"` is
excluded. Fields used: `id` (ISO3), `iso2Code`, `name`, `region.value`, `incomeLevel.value`,
`capitalCity`, `latitude`, `longitude`. 0.25 s, no key. Six economies have no coordinates
(CHI, CUW, GIB, MAF, PSE, SXM) and need a polygon centroid instead of the World Bank point.

## 7. Natural Earth country polygons

```
GET https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson
```

838 KB, 177 features, public domain, properties include `ISO_A3`, `ADM0_A3`, `ADMIN`, `CONTINENT`.
Five features have no usable `ISO_A3` and need `ADM0_A3` as a fallback. Used for point in polygon tests
when aggregating the 1 degree NASA grid into country statistics.

---

## What this means for the build

1. NASA POWER is the only source that covers every country without a key, so it is the suitability backbone.
   Global Solar Atlas is better where it exists (real PV yield), so it enriches and cross-checks.
2. Nothing is fetched per keystroke. A weekly offline job builds static JSON: country list, country resource
   aggregates on a 1 degree grid, and Ember's carbon series. A Netlify function serves a live single point
   lookup only when someone asks about a specific site.
3. Every number in the UI travels with its source name, its data period and the year it was fetched.
4. Missing stays missing. NASA fill value -999, absent GSA PVOUT, and empty Ember intensity are all shown
   as "غير متاح" with the reason, never as zero.
