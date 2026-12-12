#!/usr/bin/env node
// The hub side of the Works on kit. It reads the works-on file (workbench-works-on.json) of each
// tool on the Workbench page and writes:
//
// - works-on/works-on.js: HOSTS (each host that a tool uses) and TOOLS (the entries of each tool),
//   for the command palette and the filter of the page;
// - the "Works on" row of each card of index.html, between ROW_START and ROW_END;
// - the filter of the page (the frameworks and runtimes, by language), between FILTER_START and
//   FILTER_END.
//
// A tool with no works-on file has no row. Run it in the hub after a repo changes its works-on file:
//
//   node ember-workbench/works-on/collect.mjs             reads each file from GitHub (main branch)
//   node ember-workbench/works-on/collect.mjs --local DIR reads DIR/<tool>/workbench-works-on.json
//   node ember-workbench/works-on/collect.mjs --check     changes nothing; exit 1 when stale
//
// _tests/works-on.test.mjs tests it, and checks that index.html is current with works-on.js.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { httpGet, squash, validate } from './works-on.mjs'

export const ROW_START = '<!-- works-on-row: written by works-on/collect.mjs; do not edit -->'
export const ROW_END = '<!-- /works-on-row -->'
export const FILTER_START = '<!-- works-on-filter: written by works-on/collect.mjs; do not edit -->'
export const FILTER_END = '<!-- /works-on-filter -->'
/** The most gems that a card row shows. The other hosts are in the row, hidden, for the filter. */
export const ROW_MAX = 10
/** The kinds of host that the filter shows. */
const FILTER_KINDS = new Set(['framework', 'runtime'])

const esc = s =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

/** The tool cards of the Workbench page, in the order of the page: the id and the site. */
export function cardsOf(html) {
  return [...html.matchAll(/<article class="card"[^>]*data-tool="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map(m => ({
    id: m[1],
    site: /<h4><a href="([^"]+)"/.exec(m[2])?.[1] ?? null,
  }))
}

/**
 * The data of works-on.js. `configs` maps the id of a tool to its works-on file. `hosts` is the
 * hosts.json of the kit. Throws when the kit does not accept a file.
 */
export function collect(cards, configs, hosts) {
  const byId = new Map(hosts.hosts.map(h => [h.id, h]))
  const TOOLS = {}
  const used = new Set()
  for (const { id, site } of cards) {
    const config = configs.get(id)
    if (!config) continue
    const problems = validate(config, hosts)
    if (problems.length) throw new Error(`${id}: ${problems.join('; ')}`)
    TOOLS[id] = {
      site,
      entries: config.shelves.flatMap((shelf, index) =>
        shelf.entries.map(e => {
          used.add(e.host)
          return { host: e.host, package: e.package, registry: e.registry, version: e.version, install: e.install, shelf: index }
        }),
      ),
    }
  }
  const HOSTS = {}
  for (const h of hosts.hosts) {
    if (!used.has(h.id)) continue
    HOSTS[h.id] = { name: h.name, kind: h.kind, language: h.language ?? null, aliases: h.aliases ?? [] }
  }
  return { HOSTS, TOOLS }
}

/** The text of works-on.js. */
export function renderModule({ HOSTS, TOOLS }) {
  return `// Written by ember-workbench/works-on/collect.mjs from the works-on file of each tool. Do not edit.
// HOSTS: each host that a tool uses (hosts.json of the kit). TOOLS: the entries of each tool, in the
// order of the Workbench page. \`shelf\` is the index of the shelf of the entry; the card shows shelf 0.
export const HOSTS = ${JSON.stringify(HOSTS, null, 1)};

export const TOOLS = ${JSON.stringify(TOOLS, null, 1)};
`
}

/** The "Works on" row of one card. */
export function cardRow(id, { HOSTS, TOOLS }) {
  const tool = TOOLS[id]
  let shown = 0
  const items = tool.entries.map(e => {
    const host = HOSTS[e.host]
    const next = e.version ? '' : ', next release'
    const title = e.version ? host.name : `${host.name} · Next release`
    const inView = e.shelf === 0 && shown < ROW_MAX
    if (inView) shown++
    const attrs = `data-host="${e.host}" data-package="${esc(e.package)}"${e.version ? '' : ' class="is-next"'}${inView ? '' : ' hidden'}`
    return `<li ${attrs}><img src="images/hosts/${e.host}.svg" alt="${esc(host.name)}${next}" title="${esc(title)}" width="20" height="20" loading="lazy" decoding="async" /></li>`
  })
  const more = tool.entries.length - shown
  const label = `wo-${id}`
  return `${ROW_START}
                  <div class="wo-card" data-hosts="${tool.entries.map(e => e.host).join(' ')}" data-site="${esc(tool.site)}">
                    <p class="wo-card-label" id="${label}">Works on</p>
                    <ul class="wo-card-gems" aria-labelledby="${label}">
                      ${items.join('\n                      ')}
                    </ul>${
                      more
                        ? `\n                    <a class="wo-card-more" href="${esc(tool.site)}#servers">+${more} more<span class="wo-sr"> host${more === 1 ? '' : 's'}</span></a>`
                        : `\n                    <a class="wo-card-more" href="${esc(tool.site)}#servers">Details<span class="wo-sr"> of the hosts</span></a>`
                    }
                    <p class="wo-pkg" hidden></p>
                  </div>
                  ${ROW_END}`
}

/** The filter: a chip for each framework and runtime that a tool uses, by language. */
export function filterBlock({ HOSTS, TOOLS }) {
  const count = id => Object.values(TOOLS).filter(t => t.entries.some(e => e.host === id)).length
  const langs = new Map()
  for (const [id, host] of Object.entries(HOSTS)) {
    if (!FILTER_KINDS.has(host.kind) || !host.language) continue
    if (!langs.has(host.language)) langs.set(host.language, [])
    langs.get(host.language).push(id)
  }
  const chip = id =>
    `<button type="button" class="wo-chip" data-on="${id}" aria-pressed="false"><img src="images/hosts/${id}.svg" alt="" width="22" height="22" />${esc(HOSTS[id].name)} <span class="wo-chip-count">${count(id)}<span class="wo-sr"> tools</span></span></button>`
  return `${FILTER_START}
            <div class="wo-filter" role="group" aria-labelledby="wo-filter-title" hidden>
              <div class="wo-filter-head">
                <p class="wo-filter-title" id="wo-filter-title">Works on your back end</p>
                <p>Choose a host to see the tools with a package for it.</p>
              </div>
              <div class="wo-langs">
                ${[...langs]
                  .map(([lang, ids]) => `<div class="wo-lang"><span class="wo-lang-name">${esc(lang)}</span>${ids.map(chip).join('')}</div>`)
                  .join('\n                ')}
              </div>
              <p class="wo-result" role="status"></p>
            </div>
            ${FILTER_END}`
}

/** index.html with the filter and the row of each card written from `data`. */
export function stampHub(html, data) {
  let out = html.replace(
    new RegExp(`${escRe(FILTER_START)}[\\s\\S]*?${escRe(FILTER_END)}`),
    () => filterBlock(data),
  )
  out = out.replace(/(<article class="card"[^>]*data-tool="([^"]+)"[^>]*>)([\s\S]*?)(<\/article>)/g, (all, open, id, body, close) => {
    const cleaned = body.replace(new RegExp(`${escRe(ROW_START)}[\\s\\S]*?${escRe(ROW_END)}\\n\\s*`), '')
    if (!data.TOOLS[id]) return open + cleaned + close
    return open + cleaned.replace(/( *)<ul class="card-links">/, (m, indent) => `${indent}${cardRow(id, data)}\n${m}`) + close
  })
  return out
}

const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The works-on file of each tool with one: from GitHub, or from local checkouts. */
export async function readConfigs(cards, { local = null, get = httpGet } = {}) {
  const configs = new Map()
  for (const { id } of cards) {
    if (local) {
      try {
        configs.set(id, JSON.parse(readFileSync(join(local, id, 'workbench-works-on.json'), 'utf8')))
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
      continue
    }
    const config = await get(`https://raw.githubusercontent.com/joegaudet/${id}/HEAD/workbench-works-on.json`)
    if (config) configs.set(id, config)
  }
  return configs
}

async function main(argv) {
  const here = fileURLToPath(new URL('.', import.meta.url))
  const pagePath = join(here, '..', 'index.html')
  const modulePath = join(here, 'works-on.js')
  const at = argv.indexOf('--local')
  const local = at >= 0 ? argv[at + 1] : null
  const html = readFileSync(pagePath, 'utf8')
  const hosts = JSON.parse(readFileSync(join(here, 'hosts.json'), 'utf8'))
  const cards = cardsOf(html)
  const data = collect(cards, await readConfigs(cards, { local }), hosts)
  const page = stampHub(html, data)
  const module = renderModule(data)
  const entries = Object.values(data.TOOLS).reduce((n, t) => n + t.entries.length, 0)
  const summary = `${plural(Object.keys(data.TOOLS).length, 'tool')}, ${plural(Object.keys(data.HOSTS).length, 'host')}, ${entries} ${entries === 1 ? 'entry' : 'entries'}`
  if (argv.includes('--check')) {
    let old = ''
    try {
      old = readFileSync(modulePath, 'utf8')
    } catch {}
    const stale = [old !== module && 'works-on/works-on.js', squash(page) !== squash(html) && 'index.html'].filter(Boolean)
    console.log(stale.length ? `works-on collect: stale: ${stale.join(', ')}` : `works-on collect: ok (${summary})`)
    return stale.length ? 1 : 0
  }
  writeFileSync(modulePath, module)
  if (page !== html) writeFileSync(pagePath, page)
  console.log(`works-on collect: ${summary}`)
  console.log(`  ember-workbench/works-on/works-on.js: ${(module.length / 1024).toFixed(1)} KB`)
  console.log(`  ember-workbench/index.html: ${Object.keys(data.TOOLS).length} card rows${page === html ? ', no change' : ''}`)
  return 0
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2))
