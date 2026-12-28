// Makes dist/<demo>/index.html for each demo, and dist/manifest.json. live-demos/embed.js reads the
// manifest: it says which drawing or picture of which page each demo takes the place of.
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = resolve(root, process.env.DEMOS_OUT ?? 'dist')
const folder = join(root, 'app/demos')
const shell = readFileSync(join(out, 'index.html'), 'utf8')
const manifest = []
const only = process.env.DEMOS_ONLY

for (const file of globSync(only ? `${only}/**/demo.json` : '**/demo.json', {
  cwd: folder,
}).sort()) {
  const name = relative('.', dirname(file))
  const demo = JSON.parse(readFileSync(join(folder, file), 'utf8'))
  for (const key of ['title', 'page', 'replaces']) {
    if (typeof demo[key] !== 'string') throw new Error(`${file} needs "${key}".`)
  }
  readFileSync(join(folder, name, 'index.gts'))
  mkdirSync(join(out, name), { recursive: true })
  writeFileSync(
    join(out, name, 'index.html'),
    shell.replace(/<title>.*?<\/title>/, `<title>${demo.title}</title>`),
  )
  // A demo can have a second place, as the apps on the Workbench page.
  const { also = [], ...first } = demo
  manifest.push({ name, ...first }, ...also.map(place => ({ name, ...first, ...place })))
}
rmSync(join(out, 'index.html'))
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
console.log(`demos: ${manifest.length} places`)
