// Compares the country-card figures on the home page with the same figures on the country page.
// Any difference here is a visible contradiction between two pages.
import { spawn } from 'node:child_process'
const BASE = process.argv[2] ?? 'http://localhost:4180'
const PORT = 9347
const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu',`--remote-debugging-port=${PORT}`,'--window-size=1280,900','about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function gj(p){for(let i=0;i<40;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}${p}`);if(r.ok)return r.json()}catch{}await sleep(250)}throw 0}
const t=(await gj('/json/list')).find(x=>x.type==='page');const ws=new WebSocket(t.webSocketDebuggerUrl)
let id=0;const pend=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id)}})
const send=(me,pa={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method:me,params:pa}))})
await new Promise(r=>ws.addEventListener('open',r));await send('Page.enable')
const grab = async (route) => {
  await send('Page.navigate',{url:BASE+route}); await sleep(2600)
  const r = await send('Runtime.evaluate',{expression:`[...document.querySelectorAll('section .num, .num')].slice(0,6).map(e=>e.textContent.trim()).join(' | ')`,returnByValue:true})
  return r.result?.value ?? ''
}
const home = await grab('/')
const country = await grab('/country/EGY')
console.log('home   :', home)
console.log('country:', country)
ws.close(); chrome.kill('SIGKILL')
