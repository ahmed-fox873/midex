# Verification changelog

## 21 December 2026

**Defects the checks found that a reader would have seen**
- Morocco's parcels and both headline percentages covered Western Sahara (34.2% and 45.4% over 6,696 sites). Corrected to 26.0% and 26.2% over 3,608, with the territory cut applied in the pipeline and to the areas list.
- The map page and every country page rendered a blank page when WebGL was unavailable: the MapLibre constructor threw and took the whole React tree with it. Now an error boundary replaces the map and keeps the numbers.
- The candidate-land panel said the grid and roads were not included while the ranking was built on grid and road distance.
- Bahrain and Cabo Verde were published with parcels but had no country score and no map shape.

**False passes the checks produced, and were fixed**
- The territory check first tested parcels against `countries.geojson`, the simplified path the world map draws, not the 1:110m ring the screening mask uses. It reported a Jordanian parcel as 3.1 km outside Jordan when it was inside Jordan and inside no other country.
- The page sweep read `textContent` on `<input>` elements, which is always empty, so every number box was reported as an empty field.
- The page sweep matched Latin source names, units and ISO3 codes as "Latin on the Arabic side", and matched the `<noscript>` markup as page text.
- An early version of the small-country rule dropped 594 Jordanian parcels because a neighbouring 1:110m ring overlaps the border; it was reverted rather than shipped, and Jordan's published figure is unchanged.

**Known and open at the time of writing**
- Two empty numeric fields on the map page before a marker is selected.
- The About page was 210 characters; rewritten on 21 December with what the site computes, its sources and licences, the two-number rule, and its stated limits.
