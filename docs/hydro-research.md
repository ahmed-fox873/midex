# Hydro: what data exists, and whether a river can be scored

21 December 2026. Research only. Nothing here is built, and nothing on the site changed.

## The question

Can this site score a river for hydropower at a resolution a person could act on, the way it scores
land for solar and wind, or does the available data only support a basin-level statement?

## The candidates, and what each actually gives

| Source | What it gives | Resolution | Access |
| --- | --- | --- | --- |
| HydroRIVERS v1 | Vector river network: 8.5 million reaches, average length 4.2 km, each with length, distance to headwater and outlet, river order, and a long-term average discharge | ~4 km per reach | Free for scientific, educational and commercial use under the HydroSHEDS licence, attribution required; 618 MB global geodatabase, 544 MB shapefile, also split by continent |
| HydroATLAS v1 | The same 8.5 million reaches plus 56 hydro-environmental variables in 281 attributes: hydrology, physiography, climate, land cover, soils and geology, and anthropogenic influence, including protected areas | ~4 km per reach | Same HydroSHEDS licence; large files, distributed per basin |
| HydroBASINS | Sub-basin polygons, 1.0 million of them, with pour points | basin | Same licence |
| HydroLAKES | 1.4 million lake polygons | lake | Same licence |
| GRanD v1.3 | 7,320 reservoirs and dams with storage, purpose and year; superseded by the GDW database | point | Global Dam Watch; licence to be confirmed from the download page before any use |
| Global Power Plant Database (WRI) | Existing power plants worldwide with capacity, fuel and coordinates; the hydro subset is what would show what is already built | point | To be confirmed: the dataset has moved and the current distribution route needs checking |
| OSM waterways | River and stream lines, plus weirs and small hydro plants, crowd-mapped | varies, often better than 4 km in populated areas | ODbL, already used on this site for the grid and roads |
| National Nile-basin data | Higher-quality gauged flow for the Nile countries | gauge | Country by country, no single open licence, not a global route |

## The verdict

**A run-of-river site can be scored at a few-kilometre resolution, and the site already has half the
inputs.** HydroRIVERS gives a long-term average discharge on every reach, HydroATLAS adds slope and
protected-area attributes on the same reaches, and head comes from the AWS Terrain elevation the
site already uses for the slope screen. Power at a reach is then ρ · g · Q · H · η, with every input
named. That is the same shape of computation as the solar and wind screens, on a comparable grid.

**What it cannot be is a feasibility score, and the difference matters.** The discharge is a
long-term average: it says nothing about the dry season, when a run-of-river plant produces least.
It says nothing about environmental flow requirements, which in many countries decide whether a
reach can be used at all. It says nothing about water rights, existing abstraction, sediment, or
whether a weir already exists. And the terrain gives a drop between two points, not a surveyed
headrace.

So the honest product is a **reach-level run-of-river indicator**, shown as its own layer with its
own caveats, and never folded into the solar and wind score. What a reader would get: a river reach,
its average flow, the drop along it, the power that implies, and the four things that decide whether
it is buildable, stated as not included.

## What it would take

1. Download HydroRIVERS for the countries in scope (Africa first: 116 MB), clip to borders.
2. Join elevation at both ends of each reach from the terrain tiles already cached, giving head.
3. Compute power per reach, keep reaches above a stated minimum, and rank by power per kilometre.
4. Overlay GRanD and OSM weirs to mark reaches that already have a structure.
5. Publish as a separate hydro layer with its own method note and its own caveat block, with the
   existing hydro share of generation (Ember) left exactly as it is.

Estimated cost: two to three hours for the first country, then minutes each. The risk is not
compute, it is the licence text for GRanD and the WRI plant database, which must be read before
either is used.

## What I have not done

Downloaded nothing, computed nothing, and changed nothing on the site. The licences for GRanD and
the Global Power Plant Database need reading from their own download pages before either is used;
the HydroSHEDS licence permits commercial use with attribution and is the one route that is already
clear.


## The build, in practice

The HydroRIVERS archive is served from `data.hydrosheds.org`, which sits behind a bot challenge: curl
and every non-browser client get an HTML challenge page instead of the zip. The cloud browser gets a
200 and a 107,873,468-byte zip, so the extraction runs inside the page
(`scripts/site-build/hydro_extract.js`) and comes back as JSON:

1. Read the zip's central directory in memory, inflate `.shx`, `.shp` and `.dbf` with
   `DecompressionStream('deflate-raw')`.
2. Walk the `.shx` index. Its record offsets are BIG-endian and counted in 16-bit words - reading
   them little-endian is what produced zero matches on the first three attempts.
3. Keep shape type 3 (polyline) records whose bounding box meets the country box, join
   `DIS_AV_CMS`, `LENGTH_KM`, `ORD_STRA` and `DIST_UP_KM` from the `.dbf` (record length 103 bytes,
   14 numeric fields), and simplify each line to at most 8 vertices.
4. The Python step clips to the country polygon, reads elevation at both ends of each reach from the
   terrain tiles already cached, and computes power = rho * g * Q * H * eta.

Verified against the Africa archive: 1,527,551 reaches in total, 43,839 whose bounding box meets
Egypt's, and the attribute table confirmed field by field.
