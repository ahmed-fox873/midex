// Proof harness: hits every external source the site depends on and prints what actually came back.
// Run: node scripts/probe-sources.mjs
const POINTS = [
  ["Cairo, EG", 30.04, 31.24], ["Reykjavik, IS", 64.15, -21.94], ["Nairobi, KE", -1.29, 36.82],
  ["Santiago, CL", -33.45, -70.67], ["Perth, AU", -31.95, 115.86], ["Tokyo, JP", 35.68, 139.69],
  ["Anchorage, US", 61.22, -149.90], ["Ushuaia, AR", -54.80, -68.30], ["Singapore, SG", 1.35, 103.82],
  ["Mumbai, IN", 19.08, 72.88],
];
const t0 = () => performance.now();
async function get(url, ms = 30000) {
  const ac = new AbortController(); const id = setTimeout(() => ac.abort(), ms); const s = t0();
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'user-agent': 'midex-renewable-energy/1.0/1.0' } });
    return { ok: r.ok, status: r.status, ms: Math.round(t0() - s), text: await r.text() };
  } catch (e) { return { ok: false, status: 0, ms: Math.round(t0() - s), text: String(e) }; }
  finally { clearTimeout(id); }
}
const num = (x) => (x == null || x === -999 ? null : Math.round(x * 100) / 100);

console.log('# NASA POWER point climatology + Global Solar Atlas\n');
for (const [name, lat, lon] of POINTS) {
  const n = await get(`https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,WS10M,WS50M,T2M&community=RE&longitude=${lon}&latitude=${lat}&format=JSON`);
  let np = {}, nr = '';
  try { const o = JSON.parse(n.text); np = o.properties.parameter; nr = o.header.range; } catch {}
  const g = await get(`https://api.globalsolaratlas.info/data/lta?loc=${lat},${lon}`);
  let gp = null; try { gp = JSON.parse(g.text).annual.data; } catch {}
  console.log(name.padEnd(15),
    'solar', String(num(np.ALLSKY_SFC_SW_DWN?.ANN)).padStart(5),
    'ws50', String(num(np.WS50M?.ANN)).padStart(5),
    't2m', String(num(np.T2M?.ANN)).padStart(5),
    '| pvout', gp?.PVOUT_csi ? String(Math.round(gp.PVOUT_csi)).padStart(5) : '  n/a',
    '| ms', `${n.ms}/${g.ms}`,
    g.ok ? '' : `GSA ${g.status}`);
}
console.log('\nNASA header range:', (await get(`https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M&community=RE&longitude=31.24&latitude=30.04&format=JSON`)).text.match(/"range":"[^"]+"/)?.[0]);

console.log('\n# NASA POWER regional (1 degree grid, one parameter per request)');
const reg = await get('https://power.larc.nasa.gov/api/temporal/climatology/regional?parameters=ALLSKY_SFC_SW_DWN&community=RE&latitude-min=22&latitude-max=32&longitude-min=25&longitude-max=35&format=JSON');
const regj = JSON.parse(reg.text);
console.log('features', regj.features.length, 'bytes', reg.text.length, 'ms', reg.ms, 'first', JSON.stringify(regj.features[0].properties).slice(0, 160));

console.log('\n# Ember yearly electricity data');
const em = await get('https://files.ember-energy.org/public-downloads/generation/outputs/release_generation_yearly_global.csv', 60000);
console.log('status', em.status, 'bytes', em.text.length, 'ms', em.ms, 'rows', em.text.split('\n').length);

console.log('\n# World Bank country reference');
const wb = await get('https://api.worldbank.org/v2/country?format=json&per_page=400');
const [meta, rows] = JSON.parse(wb.text);
console.log('total', meta.total, 'economies', rows.filter(r => r.region.value !== 'Aggregates').length, 'ms', wb.ms);

console.log('\n# Natural Earth polygons');
const ne = await get('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_admin_0_countries.geojson');
console.log('features', JSON.parse(ne.text).features.length, 'bytes', ne.text.length, 'ms', ne.ms);

console.log('\n# Global Wind Atlas, expected to fail (documented in the brief)');
for (const u of ['https://api.globalwindatlas.info/data/lta?loc=55,10', 'https://wps.globalwindatlas.info/?service=WPS&request=GetCapabilities']) {
  const r = await get(u, 15000); console.log(r.status, u);
}
