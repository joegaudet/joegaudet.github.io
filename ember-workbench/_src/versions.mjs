#!/usr/bin/env node
// The versions in the rows of the Workbench page, from npm: the latest release of the package that
// the npm link of a row names. Run it after a release of a tool.
//
//   node ember-workbench/_src/versions.mjs           write the versions into index.html
//   node ember-workbench/_src/versions.mjs --check   change nothing; exit 1 when one is old
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../index.html', import.meta.url)
const html = readFileSync(path, 'utf8')
const changed = []
let out = html
for (const [row, id] of html.matchAll(/<article class="card" id="([^"]+)"[\s\S]*?<\/article>/g)) {
  const name = /href="https:\/\/www\.npmjs\.com\/package\/([^"]+)"/.exec(row)?.[1]
  const now = /<span class="version">([^<]+)</.exec(row)?.[1]
  if (!name || !now) continue // a preview, or a tool with no release
  const res = await fetch(`https://registry.npmjs.org/${name}/latest`)
  if (!res.ok) throw new Error(`${name}: ${res.status}`)
  const { version } = await res.json()
  if (version === now) continue
  changed.push(`${id} ${now} -> ${version}`)
  out = out.replace(row, () => row.replace(`<span class="version">${now}<`, `<span class="version">${version}<`))
}
console.log(changed.length ? changed.join('\n') : 'versions: ok')
if (process.argv.includes('--check')) process.exitCode = changed.length ? 1 : 0
else if (changed.length) writeFileSync(path, out)
