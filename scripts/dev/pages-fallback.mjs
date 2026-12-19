// GitHub Pages has no rewrite rule: it serves 404.html for an unknown path, so a copy of the
// app shell there makes every deep link work. .nojekyll stops Pages from dropping files that start with an underscore.
import { copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dist = 'dist'
copyFileSync(join(dist, 'index.html'), join(dist, '404.html'))
writeFileSync(join(dist, '.nojekyll'), '')
console.log('wrote dist/404.html and dist/.nojekyll')
