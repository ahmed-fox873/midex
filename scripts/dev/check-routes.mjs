// Loads each route from the built output and reports what actually rendered: text length, a keyword, and weight.
import { spawn } from 'node:child_process'
const BASE = process.argv[2] ?? 'http://localhost:4180'
const PORT = 9344
const ROUTES = [
  ['/', ['Renewable resource screening', 'Sudan']],
  ['/map', ['Resource map', 'Top countries']],
  ['/country/EGY', ['Egypt', 'Cost and savings', 'Carbon impact']],
  ['/methodology', ['Method and sources', 'NASA POWER']],
  ['/participate', ['Join a project']],
  ['/about', ['About']],
]
const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',`--remote-debugging-port=${PORT}`,'--window-size=1280,900','about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function getJson(path) { for (let i=0;i<40;i++){ try { const r = await fetch(`http://127.0.0.1:${PORT}${path}`); if (r.ok) return r.json() } catch {} await sleep(250) } throw new Error('no devtools') }
const targets = await getJson('/json/list')
const ws = new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl)
let id = 0; const pending = new Map()
ws.addEventListener('message', (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id) } })
const send = (method, params={}) => new Promise((res) => { const mid=++id; pending.set(mid,res); ws.send(JSON.stringify({id:mid,method,params})) })
await new Promise((r)=>ws.addEventListener('open',r))
await send('Page.enable')
const out = []
for (const [route, keys] of ROUTES) {
  await send('Page.navigate', { url: BASE + route })
  await sleep(2200)
  const r = await send('Runtime.evaluate', { expression: 'document.body.innerText', returnByValue: true })
  const text = r.result?.value ?? ''
  out.push({ route, chars: text.length, missing: keys.filter((k) => !text.includes(k)), ok: keys.every((k) => text.includes(k)) })
}
console.log(JSON.stringify(out, null, 1))
ws.close(); chrome.kill('SIGKILL')
