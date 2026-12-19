// Per route: what rendered, and exactly which files the browser fetched (bytes on the wire).
import { spawn } from 'node:child_process'
const BASE = process.argv[2] ?? 'http://localhost:4180'
const PORT = 9345
const ROUTES = ['/', '/map', '/country/EGY', '/methodology', '/participate', '/about']
const chrome = spawn('google-chrome', ['--headless=new','--no-sandbox','--disable-gpu','--hide-scrollbars',`--remote-debugging-port=${PORT}`,'--window-size=1280,900','about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function getJson(p){for(let i=0;i<40;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}${p}`);if(r.ok)return r.json()}catch{}await sleep(250)}throw new Error('no devtools')}
const t = (await getJson('/json/list')).find(x=>x.type==='page')
const ws = new WebSocket(t.webSocketDebuggerUrl)
let id=0; const pend=new Map(); const resp=[]
ws.addEventListener('message',(ev)=>{const m=JSON.parse(ev.data)
  if(m.method==='Network.responseReceived'){const r=m.params.response; if(!r.url.startsWith('data:')) resp.push({requestId:m.params.requestId,url:r.url,type:m.params.type,status:r.status})}
  if(m.method==='Network.loadingFinished'){const r=resp.find(x=>x.requestId===m.params.requestId); if(r){r.bytes=m.params.encodedDataLength}}
  if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id)}})
const send=(method,params={})=>new Promise(res=>{const mid=++id;pend.set(mid,res);ws.send(JSON.stringify({id:mid,method,params}))})
await new Promise(r=>ws.addEventListener('open',r))
await send('Page.enable'); await send('Network.enable'); await send('Runtime.enable')
const results=[]
for (const route of ROUTES) {
  resp.length = 0
  await send('Page.navigate',{url:BASE+route}); await sleep(2500)
  const ev = await send('Runtime.evaluate',{expression:'document.body.innerText',returnByValue:true})
  const text = ev.result?.value ?? ''
  const files = resp.filter(r=>r.bytes).map(r=>({u:r.url.replace(BASE,''),kb:+(r.bytes/1024).toFixed(1),type:r.type}))
  results.push({route, chars:text.length, requests:files.length, totalKB:+files.reduce((a,b)=>a+b.kb,0).toFixed(1), biggest: files.slice().sort((a,b)=>b.kb-a.kb)[0], first120: text.replace(/\n+/g,' | ').slice(0,160)})
}
console.log(JSON.stringify(results,null,1))
ws.close(); chrome.kill('SIGKILL')
