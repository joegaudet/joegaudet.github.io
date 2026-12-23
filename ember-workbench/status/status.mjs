#!/usr/bin/env node
// The public status page of the Ember Workbench: the open work of each tool, from GitHub.
//
// It reads only public data: the public repos of the ember-workbench org that are tools in
// footer/family.json. A repo that is not in the family, or is not public, is not on the page.
//
//   node ember-workbench/status/status.mjs           read GitHub, write status/index.html
//   node ember-workbench/status/status.mjs --json    read GitHub, print the data, write nothing
//
// Give a token for a reliable run: GH_TOKEN=$(gh auth token) node ember-workbench/status/status.mjs
// A run makes one search request for each 100 results (about ten in a normal week). Without a token,
// GitHub permits ten search requests in a minute, so a busy week can fail. The search API gives at
// most 1000 results; the run stops with an error, and writes nothing, when a search gets fewer
// results than its count. It uses only the REST API.
// _tests/status.test.mjs tests it.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { renderFooter } from '../footer/footer.mjs'

const ORG = 'ember-workbench'
const API = 'https://api.github.com'
/** The branch of the version PR that changesets opens in each repo. */
const VERSION_BRANCH = 'changeset-release/main'
/** The days of merged work that the Shipped column shows. */
const SHIPPED_DAYS = 7
/** The most items that a cell shows. The cell gives the count of the others. */
const CELL_MAX = 6
const PAGE_URL = 'https://ember-workbench.dev/status/'

const COLUMNS = [
  ['issues', 'Open issues', 'Issues that wait for work.'],
  ['progress', 'In progress', 'Draft pull requests.'],
  ['review', 'In review', 'Pull requests that wait for a review or a merge.'],
  ['release', 'Release next', 'Version pull requests: the next release of each package.'],
  ['shipped', 'Shipped', `Pull requests merged in the last ${SHIPPED_DAYS} days.`],
]

const esc = s =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
const repoOf = it => /\/repos\/[^/]+\/([^/]+)$/.exec(it.repository_url ?? '')?.[1]
const fromOrg = it => (it.repository_url ?? '').startsWith(`${API}/repos/${ORG}/`)
const isBot = it => it.user?.type === 'Bot'
const slim = it => ({ n: it.number, title: it.title, url: it.html_url, updated: it.updated_at })

/**
 * The data of the page. `raw` has the names of the public repos and the search items: `open`
 * (open PRs), `versions` (the URLs of the open version PRs), `issues` and `merged`.
 */
export function classify(raw, family, now) {
  const allowed = new Set(raw.publicRepos)
  const versions = new Set(raw.versions)
  const projects = family.tools
    .filter(t => allowed.has(t.slug))
    .map(t => ({ slug: t.slug, name: t.name, kind: t.kind, site: t.url, issues: [], progress: [], review: [], release: [], shipped: [], bots: 0 }))
  const bySlug = new Map(projects.map(p => [p.slug, p]))
  const target = it => (fromOrg(it) ? bySlug.get(repoOf(it)) : undefined)

  for (const it of raw.open) {
    const p = target(it)
    if (p) placeOpen(p, it, versions)
  }
  for (const it of raw.issues) target(it)?.issues.push(slim(it))
  for (const it of raw.merged) if (!isBot(it)) target(it)?.shipped.push(slim(it))

  const sum = f => projects.reduce((n, p) => n + f(p), 0)
  const totals = Object.fromEntries(COLUMNS.map(([key]) => [key, sum(p => p[key].length)]))
  totals.bots = sum(p => p.bots)
  return { checked: now, projects, totals }
}

/** An open PR goes to Release next (a version PR), the bot count, In progress (a draft) or In review. */
function placeOpen(p, it, versions) {
  if (versions.has(it.html_url)) p.release.push(slim(it))
  else if (isBot(it)) p.bots++
  else (it.draft ? p.progress : p.review).push(slim(it))
}

/** One cell: the newest items first, at most CELL_MAX, then the count of the others. */
function cell(items) {
  if (!items.length) return '<p class="st-none">None</p>'
  const shown = [...items].sort((a, b) => String(b.updated).localeCompare(String(a.updated))).slice(0, CELL_MAX)
  const rows = shown.map(i => {
    const safe = /^https:\/\/github\.com\//.test(i.url) ? i.url : null
    const text = `<span class="st-n">#${esc(i.n)}</span> ${esc(i.title)}`
    return `<li>${safe ? `<a href="${esc(safe)}">${text}</a>` : text}</li>`
  })
  const more = items.length - shown.length
  return `<ul>${rows.join('')}</ul>${more > 0 ? `<p class="st-more">and ${more} more</p>` : ''}`
}

function lane(p) {
  const open = p.issues.length + p.progress.length + p.review.length + p.release.length
  const repo = `https://github.com/${ORG}/${p.slug}`
  const bots = p.bots ? `, ${p.bots} dependency ${p.bots === 1 ? 'update' : 'updates'}` : ''
  return `<section class="lane" style="--tool: var(--${esc(p.slug)}, var(--accent))" aria-labelledby="st-${esc(p.slug)}">
  <header class="lane-head">
    <h2 id="st-${esc(p.slug)}"><img src="../images/logos/${esc(p.slug)}.svg" alt="" width="22" height="22"> ${esc(p.name)}</h2>
    <p>${open} open${bots} · <a href="${esc(p.site)}">Site</a> · <a href="${esc(repo)}">Repo</a></p>
  </header>
  <div class="cells">${COLUMNS.map(([key, name]) => `<div class="cell" data-col="${key}"><h3>${name} <span>${p[key].length}</span></h3>${cell(p[key])}</div>`).join('')}</div>
</section>`
}

const THEME = `(function () {
  var root = document.documentElement;
  var dark = window.matchMedia("(prefers-color-scheme: dark)");
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  if (saved) root.dataset.theme = saved;
  function sync() {
    var active = root.dataset.theme || (dark.matches ? "dark" : "light");
    root.dataset.themeActive = active;
    var button = document.querySelector(".theme-toggle");
    if (button) button.setAttribute("aria-label", "Switch to " + (active === "dark" ? "light" : "dark") + " theme");
  }
  sync();
  dark.addEventListener("change", sync);
  document.addEventListener("DOMContentLoaded", sync);
  document.addEventListener("click", function (event) {
    if (!event.target.closest(".theme-toggle")) return;
    root.dataset.theme = root.dataset.themeActive === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) {}
    sync();
  });
})();`

/** The whole page. `footer` is the HTML of the Workbench footer. */
export function renderPage(data, footer) {
  const t = data.totals
  const when = new Date(data.checked).toISOString().replace(/:\d\d\.\d+Z$|:\d\dZ$/, ' UTC').replace('T', ' at ')
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Ember Workbench: status</title>
<link rel="canonical" href="${PAGE_URL}">
<meta name="description" content="The open issues, the pull requests and the next releases of each Ember Workbench tool, from GitHub.">
<meta name="theme-color" content="#0b0b14">
<link rel="icon" href="../images/favicon.svg" type="image/svg+xml">
<script>${THEME}</script>
<link rel="stylesheet" href="../site.css">
<link rel="stylesheet" href="status.css">
<link rel="stylesheet" href="../workbench-footer.css">
</head>
<body>
<nav class="site-nav" aria-label="Site">
  <div class="container">
    <a href="../" class="brand-link"><img src="../images/logo.svg" alt="" width="28" height="28">Ember Workbench</a>
    <ul>
      <li><a href="../">Tools</a></li>
      <li class="wide-only"><a href="../knowledge-base/">Knowledge base</a></li>
      <li><button class="theme-toggle" type="button" aria-label="Toggle theme"><svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg></button></li>
    </ul>
  </div>
</nav>
<main class="st">
  <header class="st-head">
    <h1>The open work on each Workbench tool</h1>
    <p>The issues, the pull requests and the next releases of each tool, from the public repos on GitHub. Checked on <time datetime="${esc(data.checked)}">${esc(when)}</time>.</p>
    <p class="st-totals">${t.issues} open issues · ${t.progress} in progress · ${t.review} in review · ${t.release} releases next · ${t.shipped} shipped in ${SHIPPED_DAYS} days</p>
  </header>
  <div class="heads" aria-hidden="true">${COLUMNS.map(([key, name, hint]) => `<div data-col="${key}"><strong>${name}</strong><span>${hint}</span></div>`).join('')}</div>
${data.projects.map(lane).join('\n')}
</main>
${footer}
</body>
</html>
`
}

/** All the results of one search. Throws when GitHub gives fewer results than its count. */
export async function search(q, token) {
  const items = []
  let total = 0
  for (let page = 1; page <= 10; page++) {
    const url = `${API}/search/issues?q=${encodeURIComponent(q)}&per_page=100&page=${page}`
    const body = await get(url, token)
    total = body.total_count
    items.push(...body.items)
    if (items.length >= total || body.items.length < 100) break
  }
  if (items.length < total) throw new Error(`The search "${q}" got ${items.length} of ${total} results.`)
  return items
}

async function get(url, token) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'ember-workbench-status' }
  if (token) headers.Authorization = `Bearer ${token}`
  const res = await fetch(url, { headers })
  if (!res.ok) {
    const hint = res.status === 403 || res.status === 429 ? ' Set GH_TOKEN for a higher rate limit.' : ''
    throw new Error(`${res.status} ${res.statusText} for ${url}.${hint}`)
  }
  return res.json()
}

/** The raw data from GitHub. Only public repos count, also when the token can read others. */
export async function fetchRaw(token, now) {
  const repos = await get(`${API}/orgs/${ORG}/repos?type=public&per_page=100`, token)
  const since = new Date(Date.parse(now) - SHIPPED_DAYS * 864e5).toISOString().slice(0, 10)
  // One search at a time, so a run without a token does not hit the limit in one burst.
  const open = await search(`org:${ORG} is:pr is:open`, token)
  const versions = await search(`org:${ORG} is:pr is:open head:${VERSION_BRANCH}`, token)
  const issues = await search(`org:${ORG} is:issue is:open`, token)
  const merged = await search(`org:${ORG} is:pr is:merged merged:>=${since}`, token)
  return {
    publicRepos: repos.filter(r => r.visibility === 'public' && !r.archived).map(r => r.name),
    open,
    versions: versions.map(v => v.html_url),
    issues,
    merged,
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const here = fileURLToPath(new URL('.', import.meta.url))
  const family = JSON.parse(readFileSync(join(here, '../footer/family.json'), 'utf8'))
  const config = JSON.parse(readFileSync(join(here, '../../workbench-footer.json'), 'utf8'))
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z')
  const data = classify(await fetchRaw(process.env.GITHUB_TOKEN || process.env.GH_TOKEN, now), family, now)
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(data, null, 1))
  } else {
    const footer = renderFooter(config, family, { up: '../', page: 'status/index.html' })
    writeFileSync(join(here, 'index.html'), renderPage(data, footer))
    const t = data.totals
    console.log(`status/index.html: ${data.projects.length} tools, ${t.review} in review, ${t.progress} in progress, ${t.release} releases next.`)
  }
}
