# Goal audit — does the site answer the four questions?

21 December 2026. The reader this is measured against: someone who wants to build a solar or wind
plant. Four questions, one verdict each. This is an audit only; nothing was changed to make an
answer look better.

## 1. Where do I build it? — PARTLY

**Yes, for 41 of 195 countries.** A country page lists ten candidate parcels, each with its own
coordinates, area, score, distance to the nearest mapped power line (and voltage), nearest road,
nearest city, daily irradiance, wind speed, the cheaper technology at that parcel, the plant
capacity that fits, its build cost, its lifetime cost of power, annual energy, displaced fuel and
avoided emissions. Ranking is 60% resource + 40% access (grid, road, city). Every parcel is a
0.01 degree block (~1.1 km) that survived water, built-up land, cropland, protected-area and
5%-slope screens.

**No for the other 154 countries.** Those pages say parcel screening "is still being built" and
show only country- and area-level figures.

**No for wind, anywhere, at parcel level.** The parcel ranking is sunshine only. Wind enters a
parcel card only as a comparison at the same block ("wind is cheaper here at X $/MWh"), from the
50 m mean wind of that block. A wind developer gets no ranked wind sites, no turbine layout, no
land take per MW.

**No for hydro.** Only the existing hydro share of a country's electricity is shown.

What it would take: continue the parcel rollout (already the standing work), and rank wind parcels
on wind capacity factor with the same access terms rather than on irradiance. Both are changes to
the screening pipeline, not to the page.

## 2. What does the plant cost? — YES, with two named gaps

Cost is computed, not quoted: installed cost 667 $/kW solar PV and 976 $/kW onshore wind (IRENA,
Renewable Power Generation Costs in 2025), O&M from IRENA 2023 by OECD/non-OECD, real WACC 5%
OECD and China / 7.5% elsewhere, 25-year life, discounted to a levelised cost. The visitor sets
capacity (10-2000 MW). Build cost, LCOE and lifetime cost are all shown, with the formula and the
inputs printed under them.

**Gap A: the installed cost is a global weighted average, not the country's.** Real EPC cost in
most of Africa runs above the global average, so the build cost on a Nigerian or Sudanese page is
optimistic, and nothing on the page says that it is a global figure.

**Gap B: the connection is not in the number.** Grid connection, land and permits are excluded and
stated as excluded. For a 50 MW plant 20 km from a line the connection alone can be a tenth of
capex, so the cost shown is a floor, not a total.

## 3. How much money does it save or earn? — NO

This is the real hole. The site has no electricity price of any kind: no tariff file, no PPA
benchmark, no avoided-cost figure. The only savings number anywhere is on the map page, and it
appears only if the visitor types their own cents/kWh into a box. A reader who asks "what does this
save me" gets nothing by default, on every page.

What it would take, without inventing a number: the country's fossil share of generation is
already in the repo (Ember, `carbon.json`), and IRENA publishes fossil-fuel generation cost
benchmarks. Value of displaced generation = annual GWh x fossil share x that benchmark gives a
sourced avoided-cost per MWh; from it, annual value, payback years (build cost / (annual value -
O&M)) and lifetime net. The visitor's own tariff stays as the alternative input. There is no open,
licensed, global retail-tariff dataset I would trust, so a sourced tariff per country is not
available at this quality; avoided cost is.

## 4. How much carbon does it avoid? — YES

Annual avoided emissions = annual GWh x (grid carbon intensity - the plant's own lifecycle
footprint), shown for a year and over 25 years, on the parcel card, the planner and the map mark.
Intensity is Ember's latest year for that country; lifecycle is IPCC AR5 Annex III medians (48
g/kWh solar PV, 11 wind). Where a country's grid is already cleaner than the technology, the
figure says unavailable instead of going negative.

One wording gap: the calculation uses the country's **average** grid intensity, and the page says
"the grid it displaces", which reads as marginal. Average and marginal can differ by a factor of
two on a grid with peaking gas.

## Found while reading, not fixed

- The candidate-land panel says "Not included: the electricity grid, roads" while the ranking is
  built from grid and road distance. That sentence is false as written.
- The home page hydro card links to `/map?tech=hydro`, and the map only accepts `solar` or `wind`,
  so the link silently shows everything.
- Avoided emissions are computed in three places: `lib/plant.ts`, a set of constants in
  `PlantPlanner.tsx` that nothing reads, and `CostPanel.tsx`'s own copy of the formula. That is the
  exact shape of the mismatch this project already fixed once.
- 46 of the 80 translation keys are not referenced anywhere.
- `MapPage` runs its data fetch inside `useMemo`, which is a side effect in a memo.

## Order of work from here

1. Verification harness that re-derives the published numbers from the raw sources with separate
   code, then a page-and-field sweep, then repeated runs.
2. Data correctness: every figure computed from a named source or quoted from one.
3. Dead code, in small commits, build green after each.
4. Then hydro research, and the savings figure above if he wants it.
