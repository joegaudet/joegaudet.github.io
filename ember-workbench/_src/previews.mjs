#!/usr/bin/env node
// Writes the pictures of the search preview (images/tools/<tool>.webp, 800px wide) from the share
// image of each tool site. Run it after a site has a new share image. It needs `cwebp`.
//
//   node ember-workbench/_src/previews.mjs            every tool
//   node ember-workbench/_src/previews.mjs spline     only this tool
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const html = readFileSync(join(root, 'index.html'), 'utf8')
const only = process.argv.slice(2)
const work = mkdtempSync(join(tmpdir(), 'previews-'))

async function get(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`${url}: ${res.status}`)
  return res
}

for (const [row, id] of html.matchAll(/<article class="card" id="([^"]+)"[\s\S]*?<\/article>/g)) {
  if (only.length && !only.includes(id)) continue
  const image = /data-image="([^"]+)"/.exec(row)[1]
  const site = /<h4><a href="([^"]+)"/.exec(row)[1]
  const share = /property="og:image"\s+content="([^"]+)"/.exec(await (await get(site)).text())?.[1]
  if (!share) throw new Error(`${site} has no share image`)
  const png = join(work, `${id}.png`)
  writeFileSync(png, Buffer.from(await (await get(share)).arrayBuffer()))
  execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '800', '0', png, '-o', join(root, image)])
  console.log(`previews: wrote ${image}`)
}
