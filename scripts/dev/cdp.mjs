// Small CDP driver: real-time screenshots (so CSS animation can be observed), plus transferred bytes per URL.
// Usage: node scripts/dev/cdp.mjs <url> <out-prefix> [waitMs] [gapMs]
import { spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

const url = process.argv[2]
const prefix = process.argv[3] ?? '/tmp/shot'
const waitMs = Number(process.argv[4] ?? 2500)
const gapMs = Number(process.argv[5] ?? 1500)
const PORT = 9333

const chrome = spawn('google-chrome', [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, '--window-size=1280,900', 'about:blank',
], { stdio: 'ignore' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function getJson(path) {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}${path}`)
      if (r.ok) return await r.json()
    } catch { /* not up yet */ }
    await sleep(250)
  }
  throw new Error('devtools not reachable')
}

const targets = await getJson('/json/list')
const page = targets.find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
let id = 0
const pending = new Map()
const responses = []
const byId = new Map()
let loadFired = null

ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data)
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result ?? msg.error); pending.delete(msg.id) }
  if (msg.method === 'Network.responseReceived') byId.set(msg.params.requestId, msg.params.response)
  if (msg.method === 'Page.loadEventFired') loadFired = msg.params.timestamp
  if (msg.method === 'Network.loadingFinished') {
    const res = byId.get(msg.params.requestId)
    if (res) responses.push({ ...res, size: msg.params.encodedDataLength })
  }
})

function send(method, params = {}) {
  return new Promise((resolve) => {
    const mid = ++id
    pending.set(mid, resolve)
    ws.send(JSON.stringify({ id: mid, method, params }))
  })
}

await new Promise((r) => ws.addEventListener('open', r))
await send('Page.enable')
await send('Network.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
const t0 = Date.now()
await send('Page.navigate', { url })
// wait for the load event, or give up after waitMs
for (let i = 0; i < waitMs / 100 && loadFired === null; i++) await sleep(100)
const loadMs = loadFired !== null ? Date.now() - t0 : null
await sleep(300)

const shot1 = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync(`${prefix}-a.png`, Buffer.from(shot1.data, 'base64'))
await sleep(gapMs)
const shot2 = await send('Page.captureScreenshot', { format: 'png' })
writeFileSync(`${prefix}-b.png`, Buffer.from(shot2.data, 'base64'))

// bytes actually transferred, per resource type
const byType = {}
for (const r of responses) {
  const key = r.mimeType?.split(';')[0] ?? 'unknown'
  byType[key] = (byType[key] ?? 0) + (r.size ?? 0)
}
const total = Object.values(byType).reduce((a, b) => a + b, 0)
console.log(JSON.stringify({ url, requests: responses.length, loadMs, byType, totalKB: Math.round(total / 1024) }, null, 1))

ws.close()
chrome.kill('SIGKILL')
