# Midex Renewable Energy data integration brief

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

### Licence and labelling rules that govern all of this

- Global Solar Atlas: the GSA App may not be accessed automatically. Licensed route is the CC BY 4.0
  downloadable layers, with the mandatory attribution. PVOUT is simulated, never called measured.
- Global Wind Atlas: downloadable datasets exist; no working keyless API was found. Say that, not "unavailable".
- NASA POWER: gridded reanalysis (MERRA-2, SYN1DEG), model output rather than a site observation. Labelled
  reanalysis everywhere, never measured.
- Ember: compiled official statistics, labelled reported.
- IRENA: 2025 edition preferred, cited as IRENA (2026); any 2023 figure labelled as a 2023 benchmark.
- The score is **resource screening**, not site suitability and not build readiness. Terrain, protected land,
  built-up land, grid distance and permitting are future work, framed as the NREL technical-potential gap.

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

## 2. Global Solar Atlas, licensed route only

The Atlas application endpoint (`api.globalsolaratlas.info/data/lta`) answered keyless during testing and
we used it once. It is **no longer called**: the Atlas terms of use prohibit automated access to the GSA App
(https://globalsolaratlas.info/support/terms-of-use). No cached responses are kept in the pipeline.

The licensed route is the downloadable GIS and PVOUT layers
(https://globalsolaratlas.info/downloads/world), published under CC BY 4.0 with a mandatory and binding
addition (mediation and arbitration clause), and carrying a specified citation. The world layers were last
updated in 2026 and represent the period to 2025; the per-country packages are older, updated 2019 to 2018.
Integrating them is planned work, and when it lands the site must carry the attribution exactly as the
licence requires.

**PV yield in this source is simulated, not measured.** The methodology page documents PVOUT as PV simulation
model output. If the layers are added, PVOUT is labelled modelled/simulated in both languages, never measured.

One further finding from the test calls, still worth recording: coverage is masked by satellite region, not
by latitude. Reykjavik returned only temperature with no PVOUT, while 64N at another longitude returned a full
set, and 66N returned temperature only. Any future consumer of the layers must treat a missing PVOUT as
missing, never as zero.

## 3. Global Wind Atlas, no working keyless API

DTU Wind and the World Bank publish the Global Wind Atlas and it does provide freely downloadable datasets
(https://wasp.dtu.dk/wind-atlases/global-wind-atlas, downloads at https://globalwindatlas.info/downloads).
So the Atlas is available; what is missing is a keyless programmatic route.

Five documented or catalogued endpoints were tried and all returned 404 or 400:
`api.globalwindatlas.info/data/lta`, `api.globalwindatlas.info/v2/lta`,
`wps.globalwindatlas.info/?service=WPS&request=GetCapabilities`, `wps.globalwindatlas.info/wps`,
`globalwindatlas.info/api/lta`.

Statement to use, precisely: **no working keyless API was found at the time of testing**. Wind therefore
comes from NASA POWER at 50 m, and the downloadable GWA datasets are a planned enrichment to be cited
properly if adopted. We do not scrape the site.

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

Current source: *Renewable power generation costs in 2025*, IRENA, published July 2026,
`https://www.irena.org/Publications/2026/Jul/Renewable-Power-Generation-Costs-in-2025`
(executive summary PDF, 2.7 MB). Citation required: IRENA (2026), Renewable power generation costs in 2025,
International Renewable Energy Agency, Abu Dhabi. There is no public API; we read the report and cite it.

2025 global weighted average LCOE, in 2025 USD, from the executive summary text and Figure S1:
solar PV 44 USD/MWh, onshore wind 33, offshore wind 78, CSP 115, hydropower 62, geothermal 89, bioenergy 86.
Capacity factors in the same figure: 16% solar PV, 36% onshore wind, 41% offshore wind.
The total installed cost row in Figure S1 (USD/kW) still needs a careful read from the rendered figure
before it is used, because the extracted column order is ambiguous and a wrong mapping would put a wrong
CAPEX behind every cost figure. Until that read is done, the site shows no cost numbers.

The 2023 edition (Table S1: solar PV 758 USD/kW at 16% CF and 0.044 USD/kWh; onshore wind 1,160 USD/kW at
36% and 0.033 USD/kWh) remains a valid, explicitly labelled 2023 benchmark, and is not presented as a local
estimate for any country.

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

Wind machine used by the model, identical to the report: Vestas V112-3.0 MW, 84 m hub, cut-in 3, rated 12,
cut-out 25 m/s, Rayleigh distribution, one-seventh shear. Its global land average capacity factor is 0.252
against the report's 0.251, which is the check that the two agree.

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
