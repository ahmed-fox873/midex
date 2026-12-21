// Runs INSIDE the cloud browser (tools cloud_browser execute-js --background), because
// data.hydrosheds.org sits behind a bot challenge that blocks curl and any non-browser client.
// It reads the HydroRIVERS shapefile out of the zip in memory, keeps the reaches whose bounding box
// meets the requested box, joins the attributes from the .dbf, simplifies each line to at most 8
// points, and returns them. Nothing is written to disk here: the result comes back as JSON and the
// Python step (hydro_reaches.py) clips it to the border and adds elevation.
//
// Replace BOX with [minLon, minLat, maxLon, maxLat] and MIN_CMS with the flow cut-off.
const BOX = [-180, -90, 180, 90]
const MIN_CMS = 1
const MAX_POINTS = 8

const url = 'https://data.hydrosheds.org/file/HydroRIVERS/HydroRIVERS_v10_af_shp.zip'
const zip = new Uint8Array(await (await fetch(url)).arrayBuffer())
const dv = new DataView(zip.buffer)
let eocd = -1
for (let i = zip.length - 22; i >= Math.max(0, zip.length - 70000); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break } }
const n = dv.getUint16(eocd + 10, true)
const cdOff = dv.getUint32(eocd + 16, true)
const ents = {}
let p = cdOff
for (let k = 0; k < n; k++) {
  const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commLen = dv.getUint16(p + 32, true)
  const csize = dv.getUint32(p + 20, true), lho = dv.getUint32(p + 42, true)
  const name = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + nameLen))
  ents[name] = { csize, lho }
  p += 46 + nameLen + extraLen + commLen
}
const inflate = async (name) => {
  const e = ents[name], lh = e.lho
  const nameLen = dv.getUint16(lh + 26, true), extraLen = dv.getUint16(lh + 28, true)
  const start = lh + 30 + nameLen + extraLen
  const raw = zip.subarray(start, start + e.csize)
  const ds = new DecompressionStream('deflate-raw')
  return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer())
}
const shx = await inflate('HydroRIVERS_v10_af_shp/HydroRIVERS_v10_af.shx')
const shp = await inflate('HydroRIVERS_v10_af_shp/HydroRIVERS_v10_af.shp')
const dbf = await inflate('HydroRIVERS_v10_af_shp/HydroRIVERS_v10_af.dbf')
const sdv = new DataView(shx.buffer), pdv = new DataView(shp.buffer), ddv = new DataView(dbf.buffer)

// .dbf field descriptors: name, type, length, in order
const fields = []
let off = 32
while (dbf[off] !== 0x0d) {
  let nm = ''
  for (let i = 0; i < 11; i++) { const c = dbf[off + i]; if (c === 0) break; nm += String.fromCharCode(c) }
  fields.push({ name: nm, type: String.fromCharCode(dbf[off + 11]), len: dbf[off + 16] })
  off += 32
}
const hdrLen = ddv.getUint16(8, true)
const recLen = ddv.getUint16(10, true)
const decoder = new TextDecoder()
const attr = (rec, name) => {
  let o = hdrLen + rec * recLen + 1
  for (const f of fields) {
    if (f.name === name) return Number(decoder.decode(dbf.subarray(o, o + f.len)).trim())
    o += f.len
  }
  return null
}

const nrec = Math.floor((shx.length - 100) / 8)
const out = []
for (let i = 0; i < nrec; i++) {
  const base = 100 + i * 8
  if (base + 8 > shx.length) break
  // .shx offsets are BIG-endian and counted in 16-bit words
  const ro = sdv.getUint32(base, false) * 2
  if (ro + 44 > shp.length) continue
  if (pdv.getUint32(ro + 8, true) !== 3) continue
  const xmin = pdv.getFloat64(ro + 12, true), ymin = pdv.getFloat64(ro + 20, true)
  const xmax = pdv.getFloat64(ro + 28, true), ymax = pdv.getFloat64(ro + 36, true)
  if (xmax < BOX[0] || xmin > BOX[2] || ymax < BOX[1] || ymin > BOX[3]) continue
  const cms = attr(i, 'DIS_AV_CMS')
  if (!(cms >= MIN_CMS)) continue
  const numParts = pdv.getInt32(ro + 44, true), numPoints = pdv.getInt32(ro + 48, true)
  const partsAt = ro + 52
  const ptsAt = partsAt + 4 * numParts
  // one line per part, simplified to at most MAX_POINTS vertices
  const lines = []
  for (let k = 0; k < numParts; k++) {
    const a = pdv.getInt32(partsAt + 4 * k, true)
    const b = k + 1 < numParts ? pdv.getInt32(partsAt + 4 * (k + 1), true) : numPoints
    const step = Math.max(1, Math.ceil((b - a) / MAX_POINTS))
    const pts = []
    for (let q = a; q < b; q += step) pts.push([Math.round(pdv.getFloat64(ptsAt + q * 16, true) * 1e4) / 1e4, Math.round(pdv.getFloat64(ptsAt + q * 16 + 8, true) * 1e4) / 1e4])
    const lastQ = b - 1
    pts.push([Math.round(pdv.getFloat64(ptsAt + lastQ * 16, true) * 1e4) / 1e4, Math.round(pdv.getFloat64(ptsAt + lastQ * 16 + 8, true) * 1e4) / 1e4])
    if (pts.length >= 2) lines.push(pts)
  }
  out.push({ id: attr(i, 'HYRIV_ID'), cms, km: attr(i, 'LENGTH_KM'), ord: attr(i, 'ORD_STRA'), upKm: attr(i, 'DIST_UP_KM'), lines })
}
return { country: 'BOX', reaches: out.length, data: out }
