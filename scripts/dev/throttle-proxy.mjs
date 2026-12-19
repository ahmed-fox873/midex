// A byte-level throttling proxy, so load time can be measured under a realistic connection
// instead of on a fast local machine. Usage:
//   node scripts/dev/throttle-proxy.mjs <targetPort> <listenPort> <kbps>
import http from 'node:http'

const [targetPort, listenPort, kbps] = [Number(process.argv[2]), Number(process.argv[3]), Number(process.argv[4] ?? 400)]
const bytesPerSecond = (kbps * 1000) / 8

http.createServer((req, res) => {
  const upstream = http.request({ host: '127.0.0.1', port: targetPort, path: req.url, method: req.method, headers: req.headers }, (up) => {
    res.writeHead(up.statusCode ?? 502, up.headers)
    let sent = 0
    const started = Date.now()
    up.on('data', (chunk) => {
      up.pause()
      const allowed = (bytesPerSecond * (Date.now() - started)) / 1000
      const wait = Math.max(0, ((sent + chunk.length - allowed) / bytesPerSecond) * 1000)
      sent += chunk.length
      setTimeout(() => { res.write(chunk); up.resume() }, wait)
    })
    up.on('end', () => res.end())
  })
  upstream.on('error', () => { res.writeHead(502); res.end('upstream error') })
  req.pipe(upstream)
}).listen(listenPort, '127.0.0.1', () => console.log(`throttle proxy :${listenPort} -> :${targetPort} at ${kbps} kbps`))
