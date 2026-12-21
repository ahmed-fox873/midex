# Midex Renewable Energy

**Live site: https://ahmed-fox873.github.io/midex/**

A global platform that shows, for every country, where renewable energy projects are suitable, what they
would cost, what they save in carbon and money, and lets people register interest to share a project's cost.
Phase one moves no money: a registration is an interest and a pledge, not a payment.

## Status

Deployed to GitHub Pages from the `gh-pages` branch of this repository. The site is a React + Vite +
TypeScript app; the data under `public/data/` is produced by the scripts in `scripts/` and committed, so the
site has no server.

What is real today: countries scored from the NASA POWER grid with a terrain and land-use screen, Ember grid
carbon intensity, installed costs and operating costs from IRENA, LCOE computed from those inputs by the
annuity formula and shown with every input on the page, candidate land from OpenStreetMap grid and road data,
and a river-reach layer for Egypt from HydroRIVERS.

What is not: river analysis exists for Egypt only, the Global Solar Atlas and Global Wind Atlas layers are not
integrated, and a country is listed only when its terrain coverage is complete - a country that is not done is
not shown as done.

## Method and sources

`/methodology` on the site, and `docs/` in this repository.
