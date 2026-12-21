// Runs the data suite N times and reports a pass rate plus the first failure of each distinct kind.
// Usage: node scripts/verify/run.mjs [runs=100] [--only=check-name-substring]
import { spawnSync } from 'node:child_process'
import path from 'node:path'

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..')
const runs = Number(process.argv[2] ?? 100)
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? null

const tally = new Map()
const firstFailure = new Map()
let passes = 0, fails = 0
const started = Date.now()

for (let i = 0; i < runs; i++) {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/verify/check_data.mjs')], { encoding: 'utf8' })
  const lines = (r.stdout ?? '').split('\n')
  for (const line of lines) {
    const m = /^(PASS|FAIL) {2}(.+?)(?: {2}\((\d+)\))?$/.exec(line)
    if (!m) continue
    const name = m[2]
    if (only && !name.includes(only)) continue
    const t = tally.get(name) ?? { pass: 0, fail: 0 }
    if (m[1] === 'PASS') t.pass++
    else {
      t.fail++
      if (!firstFailure.has(name)) {
        const detail = []
        for (const l of lines.slice(lines.indexOf(line) + 1)) {
          if (!/^ {8}/.test(l)) break
          detail.push(l.trim())
        }
        firstFailure.set(name, { run: i + 1, detail })
      }
    }
    tally.set(name, t)
  }
  if (r.status === 0) passes++
  else fails++
}

const ms = Date.now() - started
console.log(`suite runs: ${runs}   clean runs: ${passes}   runs with a failure: ${fails}   ${(ms / runs).toFixed(0)} ms per run\n`)
for (const [name, t] of tally) {
  const total = t.pass + t.fail
  console.log(`${t.fail === 0 ? 'PASS' : 'FAIL'}  ${name}   ${t.pass}/${total} (${((t.pass / total) * 100).toFixed(1)}%)`)
  const f = firstFailure.get(name)
  if (f) console.log(`        first failure at run ${f.run}: ${f.detail.slice(0, 3).join(' | ')}`)
}
process.exit(fails ? 1 : 0)
