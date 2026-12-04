#!/usr/bin/env node
// workbench-tree: one Skillsaw knowledge base for the whole Ember Workbench.
//
//   workbench-tree build              write the Workbench page (out/index.html): Ember Workbench, then
//                                     each project, then its groups, then its pages (one-pager › PRD ›
//                                     ADR, design review, walkthrough …)
//   workbench-tree build --public     write the public Workbench page of the site
//                                     (../knowledge-base/index.html, https://ember-workbench.dev/knowledge-base/).
//                                     Each page link must be a URL: a claude.ai link or a URL under
//                                     tracker.pagesUrl. A project that cannot be read stops the build
//   workbench-tree show [--links]     print the same tree. --links adds the link or the path of each page
//   workbench-tree check [--strict]   run `skillsaw tree check` in each project
//   workbench-tree stale              build, then print the pages to publish as <project>  <key>  <path>:
//                                     the `tree stale` of each project, then the Workbench page
//                                     (workbench  tree). Publish in this order
//   workbench-tree publish-record <project> <key> --url URL
//                                     run `skillsaw tree publish-record` in the project, then build. For
//                                     the Workbench page, <project> is workbench and <key> is tree
//
//   --projects FILE   the project list (default: projects.txt next to this file)
//   --out FILE        the Workbench page (default: out/index.html next to this file)
//
// The subtree of each project comes from `skillsaw tree show` in its checkout, so it is the same
// tree as the knowledge base of the project. Only publish-record writes into a project.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SITE = resolve(HERE, '../..')
const FAMILY = join(SITE, 'ember-workbench/footer/family.json')
const LOGOS = join(SITE, 'ember-workbench/images/logos')
const DEFAULTS = { projects: join(HERE, 'projects.txt'), out: join(HERE, 'out/index.html') }
/** The public Workbench page: on the site, with the URL that the `up` link of each project names. */
export const PUBLIC = {
  out: join(SITE, 'ember-workbench/knowledge-base/index.html'),
  url: 'https://ember-workbench.dev/knowledge-base/',
  home: '../',
}

/** The project name of the Workbench page in `stale` and `publish-record`, and its key. */
export const WORKBENCH = 'workbench'
export const TREE_KEY = 'tree'
const NOT_PLACED = 'Not placed'
/** The mark of a Workbench page. The build never writes over a file with no mark. */
const MARK = '<meta name="workbench-tree" content="1">'
const SKILLSAW_KB = '<meta name="skillsaw:tree" content="1">'
const CLAUDE_URL = /^https:\/\/claude\.ai\/[^\s"'<>]*$/
const HTTP = /^https?:\/\/[^\s"'<>]+$/
const SCHEME = /^[a-z][a-z0-9+.-]*:/i
const DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY = 86_400_000

let sk
try {
  sk = await import('@skillsaw/cli')
} catch {
  console.error(`✗ @skillsaw/cli is not installed: run \`npm install\` in ${HERE}`)
  process.exit(1)
}

// The parent of a page has a lower rank than the page (src/tree/core.ts of skillsaw).
const RANK = { 'one-pager': 0, prd: 1, 'design-review': 2, adr: 2, walkthrough: 3, quality: 3, triage: 3 }
const NOUNS = {
  'one-pager': ['one-pager', 'one-pagers'],
  prd: ['PRD', 'PRDs'],
  'design-review': ['design review', 'design reviews'],
  adr: ['ADR', 'ADRs'],
  walkthrough: ['walkthrough', 'walkthroughs'],
  quality: ['quality report', 'quality reports'],
  triage: ['triage run', 'triage runs'],
}
/** The statuses of a page that another page replaced or that the team does not use. */
const OLD_STATES = ['superseded', 'rejected', 'deprecated']

// ---- pure helpers (tested in workbench-tree.test.mjs) ----

const flat = (text) => String(text ?? '').split(/\s+/).filter(Boolean).join(' ')
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const posixPath = (path) => path.split(sep).join('/')

/** The projects of a project list: one `<owner/repo>:<checkout>` on each line, `#` for a comment. */
export function parseProjects(text, home = homedir()) {
  return text
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const at = line.indexOf(':')
      const repo = line.slice(0, at).trim()
      const checkout = line.slice(at + 1).trim()
      if (at < 0 || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !checkout)
        throw new Error(`projects: "${line}" must be <owner/repo>:<checkout>`)
      const slug = repo.split('/')[1]
      if (slug === WORKBENCH) throw new Error(`projects: the name ${WORKBENCH} is for the Workbench page`)
      return { repo, slug, checkout: resolve(checkout.replace(/^~(?=\/|\\|$)/, home)) }
    })
}

/** A name for a project that is not in family.json: `ember-real-enums` gives `Real Enums`. */
const nameOf = (slug) =>
  slug.replace(/^ember-/, '').split(/[-_.]/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')

/** The projects with the name and the docs link of family.json, in the order of family.json. */
export function withFamily(projects, family) {
  const tools = family?.tools ?? []
  const at = (slug) => {
    const i = tools.findIndex((t) => t.slug === slug)
    return i < 0 ? Infinity : i
  }
  return projects
    .map((p) => {
      const tool = tools.find((t) => t.slug === p.slug)
      return { ...p, name: tool?.name ?? nameOf(p.slug), url: tool?.url ?? '' }
    })
    .sort((a, b) => at(a.slug) - at(b.slug) || a.slug.localeCompare(b.slug))
}

/**
 * The tree that `skillsaw tree show` prints: each group as a heading, then `<key>  <state>  <title>`
 * for each page, with two spaces for each level under the group.
 */
export function parseShow(text) {
  if (text.trim() === 'no pages') return []
  const groups = []
  const stack = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const m = /^((?: {2})+)(\S+) {2}(.*)$/.exec(line)
    if (!m) {
      groups.push({ title: line.trim(), nodes: [] })
      stack.length = 0
      continue
    }
    const depth = m[1].length / 2
    if (!groups.length || depth > stack.length + 1) throw new Error(`skillsaw tree show: no parent for "${line.trim()}"`)
    const gap = m[3].indexOf('  ')
    const node = {
      key: m[2],
      state: gap < 0 ? m[3] : m[3].slice(0, gap),
      title: gap < 0 ? '' : m[3].slice(gap + 2),
      children: [],
    }
    stack.length = depth - 1
    ;(depth === 1 ? groups.at(-1).nodes : stack.at(-1).children).push(node)
    stack.push(node)
  }
  return groups
}

/**
 * The link of a file of a project, for a link in the file `from`: its claude.ai link, else a URL
 * under `tracker.pagesUrl`, else a relative path. Never a GitHub blob URL: it shows the HTML source.
 */
export function hrefFor({ url, pagesUrl, root, file, from }) {
  if (url && HTTP.test(url)) return url
  if (pagesUrl && HTTP.test(pagesUrl)) return `${pagesUrl.replace(/\/$/, '')}/${posixPath(relative(root, file))}`
  return posixPath(relative(dirname(from), file))
}

/**
 * The changes of the 30 days up to the newest change, newest first, 50 at most. The window ends at
 * the newest change, not today, so a build is the same on each day. A tie keeps the order of `rows`.
 */
export function whatsNew(rows, days = 30, max = 50) {
  const dated = rows.map((row, i) => ({ row, i })).filter((x) => DATE.test(x.row.date))
  const newest = dated.map((x) => x.row.date).sort().at(-1)
  if (!newest) return []
  const from = new Date(Date.parse(newest) - days * DAY).toISOString().slice(0, 10)
  return dated
    .filter((x) => x.row.date >= from)
    .sort((a, b) => b.row.date.localeCompare(a.row.date) || a.i - b.i)
    .slice(0, max)
    .map((x) => x.row)
}

/** The count of the children of a node by kind, such as "2 ADRs · 1 design review". */
export function childCounts(node) {
  const n = new Map()
  for (const c of node.children) n.set(c.kind, (n.get(c.kind) ?? 0) + 1)
  return [...n]
    .sort((a, b) => (RANK[a[0]] ?? 99) - (RANK[b[0]] ?? 99) || a[0].localeCompare(b[0]))
    .map(([kind, count]) => {
      const [one, many] = NOUNS[kind] ?? [kind, `${kind}s`]
      return `${count} ${count === 1 ? one : many}`
    })
    .join(' · ')
}

/** Each node of the groups, parents before children. */
export function walk(groups) {
  const out = []
  const visit = (nodes) => nodes.forEach((n) => (out.push(n), visit(n.children)))
  for (const g of groups) visit(g.nodes)
  return out
}

/** The project with this slug, repo or name. */
export function findProject(projects, name) {
  const want = name.toLowerCase()
  const found = projects.find(
    (p) => p.slug === want || p.repo.toLowerCase() === want || p.name.toLowerCase() === want || p.slug === `ember-${want}`,
  )
  if (!found) throw new Error(`no project "${name}". The projects are: ${projects.map((p) => p.slug).join(', ')}, ${WORKBENCH}`)
  return found
}

// ---- read the projects ----

const require = createRequire(import.meta.url)
const CLI = (() => {
  const pkg = require.resolve('@skillsaw/cli/package.json')
  return join(dirname(pkg), JSON.parse(readFileSync(pkg, 'utf8')).bin.skillsaw)
})()

/** Runs the skillsaw CLI of this folder in `cwd`. */
function skillsaw(cwd, args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' })
  return { status: r.status ?? 1, out: (r.stdout ?? '').trimEnd(), err: (r.stderr ?? '').trim() || r.error?.message || '' }
}

const tilde = (path) => (path.startsWith(homedir() + sep) ? `~${path.slice(homedir().length)}` : path)

function readJson(file, fallback) {
  if (!existsSync(file)) return fallback
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (e) {
    throw new Error(`${file} is not valid JSON: ${e.message}`)
  }
}

/** What the tree needs from one page: the parts that `skillsaw tree` reads too. */
function readPage(file, node) {
  const kind = node.key.split('/')[0]
  const page = { kind, file, title: node.title || node.key, status: node.state, state: node.state, owner: '', summary: '', date: '', changes: [] }
  if (!existsSync(file)) return page
  const doc = sk.parse(readFileSync(file, 'utf8'))
  const cells = doc.findAll('dd').filter((dd) => dd.attrs['data-meta'])
  const cell = (name) => cells.find((dd) => dd.attrs['data-meta'] === name)
  const status = cell('status')
  const h1 = doc.findAll('h1')[0]
  const date = flat(cell('created')?.text() ?? cell('date')?.text())
  return {
    ...page,
    title: h1 ? flat(h1.text()) : page.title,
    status: flat(status?.findAll('span', 'tag')[0]?.text()) || page.status,
    state: status?.attrs['data-status'] ?? page.state,
    owner: flat(cell('owner')?.text()),
    summary: sk.shortSummary(sk.leadSummary(doc)),
    date: DATE.test(date) ? date : '',
    changes: (doc.byId('changelog')?.findAll('tr') ?? [])
      .map((tr) => tr.findAll('td').map((td) => flat(td.text())))
      .filter((c) => c.length >= 3)
      .map(([date, author, change]) => ({ date, author, change })),
    replacedBy: status?.findAll('a')[0]?.attrs.href,
  }
}

/** One project: its groups, with the pages as nodes, and the files and links of its knowledge base. */
function readProject(p) {
  const project = { ...p, groups: [], problem: '', published: {}, pagesUrl: '', kb: '' }
  if (!existsSync(p.checkout)) return { ...project, problem: `no checkout at ${tilde(p.checkout)}` }
  try {
    const config = sk.loadConfig(p.checkout)
    const show = skillsaw(p.checkout, ['tree', 'show'])
    if (show.status !== 0) return { ...project, problem: `skillsaw tree show: ${show.err || 'failed'}` }
    const treeDir = join(p.checkout, config.tree)
    const tree = readJson(join(treeDir, 'tree.json'), {})
    const unused = Array.isArray(tree.groups) ? [...tree.groups] : []
    const groups = parseShow(show.out).map((g) => {
      const i = unused.findIndex((x) => x?.title === g.title)
      const meta = i >= 0 ? unused.splice(i, 1)[0] : {}
      return { ...g, id: typeof meta.id === 'string' ? meta.id : '', summary: typeof meta.summary === 'string' ? meta.summary : '' }
    })
    for (const n of walk(groups)) {
      const [kind, ...rest] = n.key.split('/')
      const dir = config.docs[kind]
      Object.assign(n, readPage(dir ? join(p.checkout, dir, rest.join('/'), 'index.html') : '', n))
    }
    const kb = join(treeDir, 'index.html')
    const pagesUrl = config.raw?.tracker?.pagesUrl
    return {
      ...project,
      groups,
      published: tree.published && typeof tree.published === 'object' ? tree.published : {},
      pagesUrl: typeof pagesUrl === 'string' ? pagesUrl : '',
      kb: existsSync(kb) && readFileSync(kb, 'utf8').includes(SKILLSAW_KB) ? kb : '',
    }
  } catch (e) {
    return { ...project, problem: e.message }
  }
}

function loadProjects(file) {
  if (!existsSync(file)) throw new Error(`no project list at ${file}`)
  return withFamily(parseProjects(readFileSync(file, 'utf8')), readJson(FAMILY, { tools: [] }))
}

// ---- the Workbench page ----

const esc = (v) => sk.escapeHtml(String(v ?? ''))
const anchor = (...parts) => parts.map((s) => String(s).replace(/[^\w-]+/g, '-')).join('-')

/** A link for an http(s) or a relative URL. Any other URL shows as code text, so it cannot run. */
function link(href, label) {
  if (href && (HTTP.test(href) || (!SCHEME.test(href) && !href.startsWith('//'))))
    return `<a href="${esc(href)}">${esc(label)}</a>`
  return href ? `${esc(label)} <code>${esc(href)}</code>` : esc(label)
}

const pageHref = (p, n, from) =>
  hrefFor({ url: p.published[n.key]?.url, pagesUrl: p.pagesUrl, root: p.checkout, file: n.file, from })
const kbHref = (p, from) =>
  p.kb ? hrefFor({ url: p.published[TREE_KEY]?.url, pagesUrl: p.pagesUrl, root: p.checkout, file: p.kb, from }) : ''

/** The "Replaced by" line of a page that another page replaced. */
function replacedLine(p, n, from) {
  const href = n.replacedBy
  if (!href) return ''
  let target
  if (!SCHEME.test(href) && !href.startsWith('/')) {
    let file = resolve(dirname(n.file), href.split('#')[0].split('?')[0])
    if (href.split('#')[0].endsWith('/')) file = join(file, 'index.html')
    else if (!file.endsWith('.html')) file = join(file, 'index.html')
    target = walk(p.groups).find((x) => x.file === file)
  }
  const to = target ? link(pageHref(p, target, from), target.title) : link(href, href)
  return `<p class="kb-replaced">Replaced by ${to}</p>`
}

function nodeHtml(p, n, from) {
  const old = OLD_STATES.includes(n.state)
  const updated = n.changes.map((c) => c.date).filter((d) => DATE.test(d)).sort().at(-1)
  const sub = [n.owner, updated && `changed ${updated}`].filter(Boolean).join(' · ')
  const counts = childCounts(n)
  const children = n.children.length
    ? `<div class="kb-children">\n${n.children.map((c) => nodeHtml(p, c, from)).join('\n')}\n</div>`
    : ''
  return `<details class="kb-node" open data-kind="${esc(n.kind)}" data-status="${esc(n.state)}" data-text="${esc(`${p.name} ${n.title} ${n.summary}`.toLowerCase())}"${old ? ' data-old' : ''}>
<summary><span class="kb-kind">${esc(sk.KINDS[n.kind]?.label ?? n.kind)}</span> ${link(pageHref(p, n, from), n.title)} <span class="tag">${esc(n.status)}</span>${sub ? ` <span class="kb-sub">${esc(sub)}</span>` : ''}${counts ? ` <span class="kb-count">${esc(counts)}</span>` : ''}</summary>
<div class="kb-body">${n.summary ? `<p class="kb-lead">${esc(n.summary)}</p>` : ''}${old ? replacedLine(p, n, from) : ''}
${children}</div>
</details>`
}

const logo = (p) => (existsSync(join(LOGOS, `${p.slug}.svg`)) ? `<span class="wb-logo" data-project="${esc(p.slug)}"></span>` : '')

function projectHtml(p, from) {
  const id = anchor('project', p.slug)
  const pages = walk(p.groups).length
  const head = `<h3 id="${id}-h">${logo(p)}${esc(p.name)}</h3>`
  if (!pages) {
    const why = p.problem ? `Not read: ${p.problem}.` : 'No skillsaw pages yet.'
    return `<section class="wb-project wb-empty" id="${id}" aria-labelledby="${id}-h">\n${head}\n<p class="kb-gsum">${esc(why)}</p>\n</section>`
  }
  const kb = kbHref(p, from)
  const links = [kb && link(kb, 'Knowledge base'), p.url && link(p.url, 'Docs')].filter(Boolean)
  const lead = `${plural(pages, 'page')} in ${plural(p.groups.length, 'group')}.`
  const groups = p.groups.map((g) => {
    const gid = anchor(id, 'group', g.id || 'not-placed')
    const title = kb ? link(`${kb}#group-${g.id || 'not-placed'}`, g.title) : esc(g.title)
    return `<section class="kb-group wb-group" id="${gid}" aria-labelledby="${gid}-h">
<h4 id="${gid}-h">${title}</h4>${g.summary ? `\n<p class="kb-gsum">${esc(g.summary)}</p>` : ''}
${g.nodes.map((n) => nodeHtml(p, n, from)).join('\n')}
</section>`
  })
  return `<section class="kb-group wb-project" id="${id}" aria-labelledby="${id}-h">
${head}
<p class="kb-gsum">${esc(lead)}${links.length ? ` ${links.join(' · ')}` : ''}</p>
${groups.join('\n')}
</section>`
}

const options = (values) => values.map(([v, label]) => `<option value="${esc(v)}">${esc(label)}</option>`).join('')

const CSS = `.wb-logo{display:inline-block;width:20px;height:20px;margin-right:var(--space-2);vertical-align:-4px;background:center/contain no-repeat}
.wb-projects{margin-top:var(--space-8)}
.wb-projects .kb-count{margin-left:var(--space-1)}
.wb-project{margin:var(--space-8) 0}
.wb-project>h3{display:flex;align-items:center}
.wb-group{margin:var(--space-4) 0 var(--space-4) var(--space-2)}
.wb-group>h4{margin:var(--space-3) 0 var(--space-1);font-size:15px}
.wb-group>h4 a{color:var(--ink);text-decoration:none}
.wb-group>h4 a:hover{color:var(--accent-strong);text-decoration:underline}
.wb-empty>h3{color:var(--muted)}
.wb-empty[hidden]{display:none}
#whats-new td:nth-child(2){white-space:nowrap}
.sk-crumbs{max-width:1180px;margin:0 auto;padding:12px max(16px,env(safe-area-inset-left,0px)) 0;font-size:13px;color:var(--muted)}
.sk-crumbs ol{display:flex;flex-wrap:wrap;gap:4px;list-style:none;margin:0;padding:0}
.sk-crumbs li+li::before{content:"\\203A";margin-right:4px;color:var(--muted)}
.sk-crumbs a{color:var(--accent);text-decoration:none}.sk-crumbs a:hover{text-decoration:underline}
.sk-crumbs [aria-current]{color:var(--muted)}`

// tree.js of skillsaw hides a group with no match. A project with no pages has no group, so this
// hides it while a filter is on.
const JS = `(() => {
  const bar = document.querySelector('#tree .kb-controls');
  if (!bar) return;
  const empty = [...document.querySelectorAll('#tree .wb-empty')];
  const fields = [...bar.querySelectorAll('input, select')];
  const apply = () => { const any = fields.some(f => f.value.trim()); for (const e of empty) e.hidden = any; };
  for (const f of fields) f.addEventListener('input', apply);
})();`

const STYLE = /<!-- skillsaw:style -->[\s\S]*?<!-- \/skillsaw:style -->/
const SCRIPT = /<!-- skillsaw:script -->[\s\S]*?<!-- \/skillsaw:script -->/
const asset = (...parts) => readFileSync(sk.assetDir(...parts), 'utf8')

/** The livery of the Workbench: the name, the logo and the accent of ember-workbench/site.css. */
const LIVERY = {
  ...sk.DEFAULT_LIVERY,
  name: 'Ember Workbench',
  logo: 'ember-workbench/images/logo.svg',
  accent: '#c2410c',
  accentDark: '#fb923c',
  fontSans: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
}

/** Fills the two runtime blocks as `buildText` of skillsaw does, with the livery of the Workbench. */
function fill(text, projects) {
  const logos = projects
    .filter((p) => existsSync(join(LOGOS, `${p.slug}.svg`)))
    .map((p) => {
      const svg = Buffer.from(sk.safeSvg(readFileSync(join(LOGOS, `${p.slug}.svg`), 'utf8'))).toString('base64')
      return `.wb-logo[data-project="${p.slug}"]{background-image:url("data:image/svg+xml;base64,${svg}")}`
    })
  const css = [sk.liveryCss(LIVERY), asset('runtime', 'base.css'), asset('tree', 'tree.css'), CSS, ...logos]
  const style = `<!-- skillsaw:style --><link rel="icon" href="${sk.faviconUri(LIVERY, SITE)}"><style>\n${css.join('\n')}</style><!-- /skillsaw:style -->`
  const data = `window.SKILLSAW=${sk.inlineJson({ brand: sk.logoMarkup(LIVERY, SITE), name: LIVERY.name })}`
  const scripts = [data, asset('runtime', 'base.js'), asset('tree', 'tree.js'), JS]
  const script = `<!-- skillsaw:script -->${scripts.map((s) => `<script>\n${sk.inlineJs(s)}</script>`).join('\n')}<!-- /skillsaw:script -->`
  return text.replace(STYLE, () => style).replace(SCRIPT, () => script)
}

/** The text of the Workbench page. It writes nothing. `pub` adds the canonical link and the crumbs. */
export function render(projects, from, family = readJson(FAMILY, {}), pub = false) {
  const all = projects.flatMap((p) => walk(p.groups).map((n) => ({ p, n })))
  const feed = whatsNew(all.flatMap(({ p, n }) => n.changes.map((c) => ({ ...c, p, n }))))
  const full = projects.filter((p) => walk(p.groups).length)
  const empty = projects.length - full.length
  const kinds = Object.keys(sk.KINDS).filter((k) => all.some(({ n }) => n.kind === k))
  const owner = family.holder?.name ?? 'Ember Workbench'
  const values = {
    MARK,
    TITLE: esc(family.workbench?.name ?? 'Ember Workbench'),
    LEAD: esc(
      `${plural(all.length, 'page')} in ${plural(full.length, 'project')}.` +
        (empty ? ` ${empty} more ${empty === 1 ? 'project has' : 'projects have'} no pages yet.` : ''),
    ),
    OWNER: esc(owner),
    PROJECTS: projects
      .map((p) => `<li><a href="#${anchor('project', p.slug)}">${logo(p)}${esc(p.name)}</a><span class="kb-count">${walk(p.groups).length}</span></li>`)
      .join(''),
    STATUSES: options([...new Set(all.map(({ n }) => n.state))].sort().map((s) => [s, s])),
    KINDOPTIONS: options(kinds.map((k) => [k, sk.KINDS[k].label])),
    TREE: projects.map((p) => projectHtml(p, from)).join('\n'),
    FEED: feed
      .map((r) => `<tr><td>${esc(r.date)}</td><td>${esc(r.p.name)}</td><td>${link(pageHref(r.p, r.n, from), r.n.title)}</td><td>${esc(r.author)}</td><td>${esc(r.change)}</td></tr>`)
      .join('\n'),
    CHANGED: esc(feed[0]?.date ?? ''),
    COUNT: esc(`${plural(all.length, 'page')} in ${plural(projects.length, 'project')}`),
    HEAD: pub
      ? `<link rel="canonical" href="${esc(PUBLIC.url)}">\n<meta name="description" content="${esc(`The plans, the PRDs and the architecture decisions of each ${family.workbench?.name ?? 'Ember Workbench'} tool, in one tree.`)}">`
      : '',
    CRUMBS: pub
      ? `<nav class="sk-crumbs" aria-label="Breadcrumb"><ol><li><a href="${esc(PUBLIC.home)}">${esc(family.workbench?.name ?? 'Ember Workbench')}</a></li><li><span aria-current="page">Knowledge base</span></li></ol></nav>`
      : '',
  }
  // One pass with a callback: a value that has `__X__` in it is not filled again.
  const text = readFileSync(join(HERE, 'template.html'), 'utf8').replace(/__([A-Z]+)__/g, (all, k) => values[k] ?? all)
  return fill(text, projects)
}

// ---- the actions ----

const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
const statePath = (out) => join(dirname(out), 'workbench-tree.json')

/**
 * Writes the Workbench page. A project that cannot be read gives one warning and an empty section.
 * With `public`, it stops on such a project and on a page with no URL, so the page has no local path.
 */
export function build({ projects: list = DEFAULTS.projects, out, public: pub = false } = {}) {
  out = resolve(out ?? (pub ? PUBLIC.out : DEFAULTS.out))
  if (existsSync(out) && !readFileSync(out, 'utf8').includes(MARK))
    throw new Error(`${out} is not a Workbench page of workbench-tree: give a different --out`)
  const projects = loadProjects(list).map(readProject)
  if (pub) {
    const problems = projects.filter((p) => p.problem).map((p) => `${p.name}: ${p.problem}`)
    if (problems.length) throw new Error(`not read: ${problems.join('; ')}`)
    const missing = projects.flatMap((p) => [
      ...walk(p.groups).filter((n) => !HTTP.test(pageHref(p, n, out))).map((n) => `${p.name} ${n.key}`),
      ...(p.kb && !HTTP.test(kbHref(p, out)) ? [`${p.name} ${TREE_KEY}`] : []),
    ])
    if (missing.length)
      throw new Error(`no URL for: ${missing.join(', ')}. Set tracker.pagesUrl in .skillsaw/config.json of the project, or publish the page`)
  } else for (const p of projects) if (p.problem) console.error(`warning: ${p.name}: ${p.problem}`)
  const text = render(projects, out, undefined, pub)
  mkdirSync(dirname(out), { recursive: true })
  if (!existsSync(out) || readFileSync(out, 'utf8') !== text) writeFileSync(out, text)
  const pages = projects.reduce((sum, p) => sum + walk(p.groups).length, 0)
  return { out, projects, pages }
}

/** The tree as text: the Workbench, then each project, its groups and `<key>  <state>  <title>`. */
export function show({ projects: list = DEFAULTS.projects, links = false } = {}) {
  const lines = ['Ember Workbench']
  for (const p of loadProjects(list).map(readProject)) {
    const pages = walk(p.groups).length
    lines.push(`  ${p.name}  ${p.problem || (pages ? tilde(p.checkout) : 'no pages')}`)
    const visit = (nodes, depth) => {
      for (const n of nodes) {
        const where = links ? `  ${p.published[n.key]?.url ?? (p.pagesUrl ? hrefFor({ pagesUrl: p.pagesUrl, root: p.checkout, file: n.file }) : n.file)}` : ''
        lines.push(`${'  '.repeat(depth)}${n.key}  ${n.state}  ${n.title}${where}`)
        visit(n.children, depth + 1)
      }
    }
    for (const g of p.groups) {
      lines.push(`    ${g.title}`)
      visit(g.nodes, 3)
    }
  }
  return lines
}

/** `skillsaw tree check` of each project, as lines. `ok` is false when one project has a problem. */
export function check({ projects: list = DEFAULTS.projects, strict = false } = {}) {
  const lines = []
  let ok = true
  for (const p of loadProjects(list)) {
    if (!existsSync(p.checkout)) {
      lines.push(`${p.slug}  no checkout at ${tilde(p.checkout)}: clone it, or change ${tilde(list)}`)
      ok = false
      continue
    }
    const r = skillsaw(p.checkout, ['tree', 'check', ...(strict ? ['--strict'] : [])])
    for (const line of (r.out || r.err).split('\n')) lines.push(`${p.slug}  ${line}`)
    if (r.status !== 0) ok = false
  }
  return { ok, lines }
}

/** Builds, then gives [project, key, path] of each page to publish, in publish order. */
export function stale(opts = {}) {
  const { out, projects } = build(opts)
  const rows = []
  for (const p of projects) {
    if (p.problem || !walk(p.groups).length) continue
    const r = skillsaw(p.checkout, ['tree', 'stale'])
    if (r.status !== 0) throw new Error(`${p.name}: skillsaw tree stale: ${r.err}`)
    if (r.out === 'none') continue
    for (const line of r.out.split('\n')) {
      const [key, path] = line.split(/ {2,}/)
      rows.push([p.slug, key, join(p.checkout, path)])
    }
  }
  const state = readJson(statePath(out), {})
  if (state.published?.hash !== sha256(out)) rows.push([WORKBENCH, TREE_KEY, out])
  return rows
}

/** Records the claude.ai link of a page of a project, or of the Workbench page, then builds. */
export function publishRecord({ project, key, url, ...opts }) {
  if (!CLAUDE_URL.test(url ?? '')) throw new Error(`--url "${url ?? ''}" must be an https://claude.ai/ URL`)
  if (project === WORKBENCH) {
    if (key && key !== TREE_KEY) throw new Error(`the key of the Workbench page is ${TREE_KEY}`)
    const { out } = build(opts)
    writeFileSync(statePath(out), JSON.stringify({ published: { url, hash: sha256(out) } }, null, 2) + '\n')
    return `${WORKBENCH}  ${TREE_KEY}: published at ${url}`
  }
  if (!key) throw new Error('publish-record needs a project and a key, such as harnessed prd/2026-12-02-slug')
  const p = findProject(loadProjects(opts.projects ?? DEFAULTS.projects), project)
  const r = skillsaw(p.checkout, ['tree', 'publish-record', key, '--url', url])
  if (r.status !== 0) throw new Error(`${p.name}: skillsaw tree publish-record: ${r.err}`)
  build(opts)
  return `${p.slug}  ${r.out}`
}

// ---- the command line ----

function parseArgv(argv) {
  const flags = {}
  const rest = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (['--strict', '--links', '--public', '--help', '-h'].includes(a)) flags[a.replace(/^-+/, '')] = true
    else if (['--projects', '--out', '--url'].includes(a)) {
      if (argv[i + 1] === undefined) throw new Error(`${a} needs a value`)
      flags[a.slice(2)] = argv[++i]
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`)
    else rest.push(a)
  }
  return { flags, rest }
}

function main(argv) {
  const { flags, rest } = parseArgv(argv)
  const [action, ...args] = rest
  const opts = { projects: flags.projects ? resolve(flags.projects) : DEFAULTS.projects, out: flags.out ? resolve(flags.out) : DEFAULTS.out }
  if (action === 'build') {
    const { out, projects, pages } = build({ ...opts, out: flags.out ? opts.out : undefined, public: flags.public })
    const full = projects.filter((p) => walk(p.groups).length)
    console.log(`${tilde(out)}: ${plural(pages, 'page')} in ${plural(full.length, 'project')}`)
    for (const p of full) console.log(`  ${p.name}: ${walk(p.groups).length}`)
  } else if (action === 'show') console.log(show({ ...opts, links: flags.links }).join('\n'))
  else if (action === 'check') {
    const { ok, lines } = check({ ...opts, strict: flags.strict })
    console.log(lines.join('\n'))
    if (!ok) process.exitCode = 1
  } else if (action === 'stale') {
    const rows = stale(opts)
    console.log(rows.length ? rows.map((r) => r.join('  ')).join('\n') : 'none')
  } else if (action === 'publish-record') {
    console.log(publishRecord({ ...opts, project: args[0], key: args[1], url: flags.url }))
  } else {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].replace(/^#!.*\n/, '').replace(/^\/\/ ?/gm, ''))
    if (action && !flags.help) process.exitCode = 2
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try {
    main(process.argv.slice(2))
  } catch (e) {
    console.error(`\x1b[1;31m✗ ${e.message}\x1b[0m`)
    process.exit(1)
  }
}
