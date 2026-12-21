# What is not yet at 100, and what "done" means for 24 December

Written 21 December, after 27 countries were published. Sizes: small is under an hour, medium is a
few hours, large is a day or more of machine time or a decision that is not mine.

## The honest headline on coverage

27 countries carry parcel data today. The world list is 195. **Full coverage by the 24th is not
achievable and I will not claim it.** The pace today was about 2.5 countries an hour while the machine
was running, and the remaining large extracts (Nigeria, Ethiopia, DRC, Sudan, Algeria, Tanzania,
Angola, Madagascar, Chad, Niger, Mali, Mozambique) each take 10 to 20 minutes of processing plus the
download, while small ones take 5.

Realistic target for the 24th: **80 to 100 countries, chosen by resource strength** - all of Africa
and the Middle East, then South and Central Asia and the strongest of South America - with the
coverage stated plainly on the site: which countries are screened, which are not yet, and that an
unscreened country is not a country with no potential. What I would cut if the pace slips: everything
outside Africa, the Middle East and South Asia, and the map layers for countries whose parcel data is
thin.

## The list

1. **Country coverage: 27 of 195.** Reason: a reader outside the covered set finds nothing for their
   country. Size: large.
2. **Participation has never run.** Schema, function and test plan are written; no project exists, so
   nothing is proven, no load test has happened, and the page is closed. Reason: the feature the whole
   product is named for does not work yet. Size: medium to build, plus a load test, blocked on
   credentials only.
3. **Layer weight.** A country's layer file still arrives whole when the map appears (Egypt 341 KB).
   Reason: it is the largest remaining thing a phone downloads. Size: small.
4. **Hand spot-checks cover 3 countries** (Tunisia, Somalia, Rwanda, 24 parcels). Reason: the screen is
   verified by hand on a sample, not everywhere. Size: medium to extend to 10 countries.
5. **No automated tests.** No test suite, no CI. Reason: every regression so far was caught by eye.
   Size: medium.
6. **Data refresh is a plan, not a job.** The weekly offline refresh described in the data brief does
   not exist as a scheduled task; every number on the site is from the 19-20 December snapshot.
   Reason: the "fast data updates" condition is unproven. Size: medium.
7. **Arabic place and area names.** Countries and cities are Arabic; admin-1 area names and capital
   names are Latin because there is no Arabic source in the data. Reason: an Arabic page with Latin
   place names reads unfinished. Size: medium (needs a licensed Arabic names source).
8. **Scores are not explained parcel by parcel.** The card shows the score, the legend explains its
   composition, but a reader cannot see the arithmetic for one parcel. Size: small.
9. **Performance is one measurement on one phone, unthrottled.** No throttled run, no Lighthouse, no
   load test. Reason: do not describe it as fast or as scaling. Size: small for the measurement,
   medium for the load test.
10. **No narrative report or requirements pack** in `docs/` beyond the data brief, the suitability
    model and the screening notes. Reason: the delivery needs something a reader can follow without
    the site. Size: medium.
11. **Accessibility and keyboard use are unchecked.** No audit, no screen-reader pass. Size: medium.
12. **The map has no excluded-area layer**, by design, and the legend says so - but a reader who wants
    to see what was excluded cannot. Size: medium (it is a data-export job).
13. **Terrain gate is verified only where countries were built.** A country whose tiles fail today is
    refused, but the refusal path has not been exercised end to end since the fix. Size: small.
14. **Two countries carry a caveat**: Libya has 2 parcels beyond any city distance (real desert
    distances, shown as such), and Somalia's grid layer is 3 segments because that is what OSM holds.
    Size: small (wording only).
15. **No staging environment.** The site is deployed to one GitHub Pages URL that doubles as staging
    and production, unlisted. Reason: nothing to promote from, and nothing to roll back to but git.
    Size: small.
