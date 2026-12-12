#!/usr/bin/env node
// workbench-tree: one Skillsaw knowledge base for the whole Ember Workbench.
//
//   workbench-tree build              write the Workbench page (out/index.html) in the frame of the
//                                     skillsaw knowledge base: the side column has each project, its root
//                                     pages and the documents under each; the main column has one pane for
//                                     the tools, then one for each root page, with a row for each kind.
//                                     It also writes index.json next to the page: the same tree as data,
//                                     for the Lumberyard server and for agents
//   workbench-tree build --public     write the public Workbench page of the site
//                                     (../knowledge-base/index.html, https://ember-workbench.dev/knowledge-base/).
//                                     Each page link must be a URL: a URL under tracker.pagesUrl, else a
//                                     claude.ai link. A reader of the site cannot open a claude.ai link
//                                     of the owner. A project that cannot be read stops the build
//   workbench-tree show [--links]     print the same tree. --links adds the link or the path of each page
//   workbench-tree check [--strict]   run `skillsaw tree check` in each project
//   workbench-tree stale              build, then print what to publish as <project>  <key>  <path>: for
//                                     each project, the pages with their own link that changed, then
//                                     its bundle (<project>  tree  <checkout>/.skillsaw/publish/tree),
//                                     which has each other page. Last, the Workbench page
//                                     (workbench  tree). Publish in this order
//   workbench-tree publish-record <project> <key> --url URL
//                                     run `skillsaw tree publish-record` in the project, then build. The
//                                     key of the bundle of a project is tree. For the Workbench page,
//                                     <project> is workbench and <key> is tree
//   workbench-tree bundle [--out DIR] [--json] [--vectors]
//                                     write the knowledge base as one claude.ai artifact (bundle.mjs): the
//                                     viewer of skillsaw with the app layer (the desktop app, the comments,
//                                     Open in app and Open in Claude Code), the Workbench page as the
//                                     overview, and the pages of each project. --json prints each file with
//                                     its path and `changed`, and the files to remove, for the publish tool.
//                                     --vectors adds the model and the vectors of the vector search (9 MB)
//   workbench-tree publish-record workbench bundle --url URL [--slug UUID]
//                                     record the link of the published bundle and the hash of each file
//                                     (bundle-record.json), so the next publish goes to the same artifact
//   workbench-tree where <anchor>     print the repo, the file and the part of a comment anchor, such as
//                                     skillsaw/prd/2026-12-04-kb-bundle#FR-4, as JSON (the kb-comments skill)
//   workbench-tree joinery --from DIR write joinery-parts.css, the Joinery parts of the app, from a Joinery
//                                     checkout (run `node build-css.mjs` in its packages/ember first)
//   workbench-tree model [--from DIR] write the int8 table of the search model (../knowledge-base/search/
//                                     model.bin) from minishlab/potion-base-8M on Hugging Face, or from
//                                     model.safetensors and tokenizer.json (or vocab.txt) in DIR
//
//   --projects FILE   the project list (default: projects.txt next to this file)
//   --out FILE        the Workbench page (default: out/index.html next to this file)
//
// The subtree of each project comes from `skillsaw tree show` in its checkout, so it is the same
// tree as the knowledge base of the project. Only publish-record writes into a project.
//
// `build` also writes search/ next to the page: the text of each section of each page (index.json) and
// a vector for each section (vectors.bin), for the search palette of the page (⌘K). See search-build.mjs.
// Skillsaw itself comes from its checkout, not from npm: see skillsaw.mjs.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { importSkillsaw, skillsawCli } from './skillsaw.mjs'
// family.json lists only the tools with a site. tools.mjs also has the kind of a bench tool with no site (Till, Foreman).
import { tools as PAGE_TOOLS } from '../../_tests/tools.mjs'

export const HERE = dirname(fileURLToPath(import.meta.url))
export const SITE = resolve(HERE, '../..')
export const FAMILY = join(SITE, 'ember-workbench/footer/family.json')
const LOGOS = join(SITE, 'ember-workbench/images/logos')
export const DEFAULTS = { projects: join(HERE, 'projects.txt'), out: join(HERE, 'out/index.html') }
/** The public Workbench page: on the site, with the URL that the `up` link of each project names. */
export const PUBLIC = {
  out: join(SITE, 'ember-workbench/knowledge-base/index.html'),
  url: 'https://ember-workbench.dev/knowledge-base/',
  /** The site: a reader under it sees the public link first in the Share panel. */
  base: 'https://ember-workbench.dev',
  home: '../',
}
/** The int8 table of the search model. Git tracks it, and the public page loads it. */
export const MODEL_FILE = join(SITE, 'ember-workbench/knowledge-base/search/model.bin')
/** The search files, in the folder `search/` next to the page. */
const SEARCH_DIR = 'search'

/** The project name of the Workbench page in `stale` and `publish-record`, and its key. */
export const WORKBENCH = 'workbench'
export const TREE_KEY = 'tree'
const NOT_PLACED = 'Not placed'
/** The folder of the bundle of a project: `skillsaw publish tree` writes it. */
const BUNDLE_DIR = '.skillsaw/publish/tree'
/** The mark of a Workbench page. The build never writes over a file with no mark. */
const MARK = '<meta name="workbench-tree" content="1">'
const SKILLSAW_KB = '<meta name="skillsaw:tree" content="1">'
/** The file name of the index, next to the Workbench page, and its mark. */
const INDEX = 'index.json'
const INDEX_VERSION = 1
const GENERATOR = 'workbench-tree'
const CLAUDE_URL = /^https:\/\/claude\.ai\/[^\s"'<>]*$/
const HTTP = /^https?:\/\/[^\s"'<>]+$/
const SCHEME = /^[a-z][a-z0-9+.-]*:/i
const DATE = /^\d{4}-\d{2}-\d{2}$/
const DAY = 86_400_000

// Skillsaw comes from its checkout, not from npm (skillsaw.mjs).
let sk
let CLI
try {
  CLI = skillsawCli()
  sk = await importSkillsaw()
} catch (e) {
  console.error(`✗ ${e.message}`)
  process.exit(1)
}
const search = await import('./search-build.mjs')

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
/** The kinds that each project pane always shows, with "None yet" when it has no page of the kind. */
const CORE_KINDS = ['one-pager', 'prd', 'adr', 'walkthrough']

// ---- pure helpers (tested in workbench-tree.test.mjs) ----

const flat = (text) => String(text ?? '').split(/\s+/).filter(Boolean).join(' ')
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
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
      const kind = tool?.kind ?? PAGE_TOOLS.find((t) => t.id === p.slug)?.kind
      return { ...p, name: tool?.name ?? nameOf(p.slug), url: tool?.url ?? '', kind }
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

/** The page link of a key in the viewer of a bundle (`pageLink` of src/share/links.ts of skillsaw). */
const pageLinkOf = (key) => (key === TREE_KEY ? '' : key.replace(/\/index$/, '').replace('/', '-'))

/**
 * The claude.ai link of a page in the bundle of its project: the link of the bundle with the page
 * link in its hash. Only a record of a bundle has `pages`. A record of skillsaw 0.4 is the
 * knowledge base page alone, with no other page in it.
 */
export function bundleHref(published, key) {
  const tree = published?.[TREE_KEY]
  if (!tree?.pages || !CLAUDE_URL.test(tree.url ?? '')) return undefined
  const link = pageLinkOf(key)
  return link ? `${tree.url}#${link}` : tree.url
}

/**
 * The rows of `stale` for one project, from the text of its `skillsaw tree stale`: the pages with
 * their own link, then the bundle. A listed page with no own link is in the bundle: with no record
 * of a bundle, `tree stale` lists each page.
 */
export function projectRows(slug, checkout, out, published) {
  const rows = []
  let bundle = false
  for (const line of out.split('\n').filter((l) => l.trim() && l.trim() !== 'none')) {
    const [key, path] = line.split(/ {2,}/)
    if (key !== TREE_KEY && published?.[key]?.url) rows.push([slug, key, join(checkout, path)])
    else bundle = true
  }
  return bundle ? [...rows, [slug, TREE_KEY, join(checkout, BUNDLE_DIR)]] : rows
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

/** The node and each node below it, in tree order. */
export const flatten = (n) => [n, ...n.children.flatMap(flatten)]

// What each document holds, from its own markup (src/tree/facts.ts of skillsaw): a short line of
// counts that tells one document from the others of its project.
const count = (n, one, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : '')
const idCount = (doc, prefix) => doc.findAll().filter((n) => new RegExp(`^${prefix}-\\d+$`).test(n.attrs.id ?? '')).length
const facts = (parts) => parts.filter(Boolean).join(' · ')
const FACTS = {
  'one-pager': (doc) =>
    facts([
      count(doc.byId('change')?.findAll(undefined, 'card').length ?? 0, 'change'),
      count(doc.byId('release')?.findAll('h3').length ?? 0, 'release step'),
      count(doc.byId('risks')?.findAll('tbody')[0]?.findAll('tr').length ?? 0, 'risk'),
    ]),
  prd: (doc) =>
    facts([count(idCount(doc, 'FR'), 'FR'), count(idCount(doc, 'NFR'), 'NFR'), count(idCount(doc, 'WI'), 'work item'), count(idCount(doc, 'FW'), 'future-work item')]),
  adr: (doc) => {
    const options = doc.byId('options')?.findAll('article', 'option') ?? []
    const pick = doc.byId('decision')?.findAll('p', 'chosen')[0]?.attrs['data-option']
    const name = options.find((o) => o.attrs.id === pick)?.findAll('h3')[0]?.text().replace(/^\s*OPT-\d+\s*/, '').trim()
    return facts([count(options.length, 'option'), name ? `chose ${name}` : ''])
  },
  walkthrough: (doc) => {
    const steps = new Set(doc.findAll('article', 'wt-step').map((a) => a.attrs['data-step']))
    const tabs = new Set(doc.findAll().map((n) => n.attrs['data-tab']))
    const parts = [tabs.has('test') && 'QA script', tabs.has('help') && 'help guide'].filter(Boolean)
    return facts([count(steps.size, 'step'), parts.join(' and ')])
  },
}

/** A line such as "12 FRs · 5 NFRs · 1 work item", or '' for a kind or a page with no facts. */
export const factsOf = (kind, doc) => FACTS[kind]?.(doc) ?? ''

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

/** Runs the skillsaw CLI of the checkout in `cwd`. */
export function skillsaw(cwd, args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' })
  return { status: r.status ?? 1, out: (r.stdout ?? '').trimEnd(), err: (r.stderr ?? '').trim() || r.error?.message || '' }
}

export const tilde = (path) => (path.startsWith(homedir() + sep) ? `~${path.slice(homedir().length)}` : path)

export function readJson(file, fallback) {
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
  const page = { kind, file, title: node.title || node.key, status: node.state, state: node.state, owner: '', summary: '', date: '', changes: [], facts: '', sections: [], anchors: [], sha256: '' }
  if (!file || !existsSync(file)) return page
  const bytes = readFileSync(file)
  const doc = sk.parse(bytes.toString('utf8'))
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
    facts: factsOf(kind, doc),
    sections: search.pageSections(doc),
    anchors: anchorsOf(doc),
    sha256: createHash('sha256').update(bytes).digest('hex'),
  }
}

/** Each `main.sheet section[id]` with an `h2` child, in page order: the parts that a comment can name. */
function anchorsOf(doc) {
  const main = doc.findAll('main', 'sheet')[0] ?? doc
  return main
    .findAll('section')
    .filter((s) => s.attrs.id)
    .map((s) => ({ id: s.attrs.id, h2: s.elements().find((e) => e.tag === 'h2') }))
    .filter((s) => s.h2)
    .map((s) => ({ id: s.id, title: flat(s.h2.text()) }))
}

/** One project: its groups, with the pages as nodes, and the files and links of its knowledge base. */
export function readProject(p) {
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

export function loadProjects(file) {
  if (!existsSync(file)) throw new Error(`no project list at ${file}`)
  return withFamily(parseProjects(readFileSync(file, 'utf8')), readJson(FAMILY, { tools: [] }))
}

// ---- the Workbench page ----

const esc = (v) => sk.escapeHtml(String(v ?? ''))
/** An id of the page: each run of other characters than letters, digits and `-` gives one `-`. */
const anchor = (...parts) => parts.join('-').replace(/[^A-Za-z0-9-]+/g, '-')
/** The pane of a root page. */
export const paneId = (p, n) => anchor('p', p.slug, n.key)
/** The row of a project in the tools pane. */
export const toolId = (p) => anchor('t', p.slug)
/** The pane of a root page in the knowledge base of its project (`paneId` of src/tree/tree.ts of skillsaw). */
const skillsawPane = (key) => anchor('p', key)

/** A link for an http(s) or a relative URL. Any other URL shows as code text, so it cannot run. */
function link(href, label) {
  if (href && (HTTP.test(href) || (!SCHEME.test(href) && !href.startsWith('//'))))
    return `<a href="${esc(href)}">${esc(label)}</a>`
  return href ? `${esc(label)} <code>${esc(href)}</code>` : esc(label)
}

/** The own claude.ai link of a page, else its link in the bundle of its project. */
const teamUrl = (p, key) => p.published[key]?.url ?? bundleHref(p.published, key)
// In the bundle (bundle.mjs), each project carries `bundle`: the path of each page in the bundle,
// relative to the overview at its root. Then each link to a page opens it in the viewer.
const pageHref = (p, n, from) =>
  p.bundle?.pages[n.key] ?? hrefFor({ url: teamUrl(p, n.key), pagesUrl: p.pagesUrl, root: p.checkout, file: n.file, from })
const kbHref = (p, from) =>
  p.bundle ? p.bundle.kb : p.kb ? hrefFor({ url: p.published[TREE_KEY]?.url, pagesUrl: p.pagesUrl, root: p.checkout, file: p.kb, from }) : ''

/**
 * A project as the public page shows it: a project with a public site links only to the site. A
 * reader of the site cannot open the claude.ai links of the owner.
 */
const publicView = (p) => (HTTP.test(p.pagesUrl) ? { ...p, published: {} } : p)

/** " Replaced by <link>." for a page that another page replaced, else ''. */
function replacedBy(p, n, from) {
  const href = n.replacedBy
  if (!href || !OLD_STATES.includes(n.state)) return ''
  let target
  if (!SCHEME.test(href) && !href.startsWith('/')) {
    let file = resolve(dirname(n.file), href.split('#')[0].split('?')[0])
    if (href.split('#')[0].endsWith('/')) file = join(file, 'index.html')
    else if (!file.endsWith('.html')) file = join(file, 'index.html')
    target = walk(p.groups).find((x) => x.file === file)
  }
  return ` Replaced by ${target ? link(pageHref(p, target, from), target.title) : link(href, href)}.`
}

const lastChange = (n) => n.changes.map((c) => c.date).filter((d) => DATE.test(d)).sort().at(-1)
const sentence = (parts) => {
  const text = parts.filter(Boolean).join(' · ')
  return text ? `${text[0].toUpperCase()}${text.slice(1)}.` : ''
}
const logo = (p) => (existsSync(join(LOGOS, `${p.slug}.svg`)) ? `<span class="wb-logo" data-project="${esc(p.slug)}"></span>` : '')

/** The kinds in the order of the rows of a pane: the parents first, then the core kinds. */
const kindOrder = () =>
  Object.keys(sk.KINDS).sort((a, b) => (RANK[a] ?? 99) - (RANK[b] ?? 99) || CORE_KINDS.indexOf(b) - CORE_KINDS.indexOf(a))

/** The pane of one root page: its documents in one row for each kind, as in the skillsaw knowledge base. */
function paneHtml(p, g, n, from) {
  const docs = flatten(n)
  const kb = kbHref(p, from)
  const tags = [
    `<span class="tag">${esc(n.status)}</span>`,
    n.owner && `<span>${esc(n.owner)}</span>`,
    lastChange(n) && `<span>Changed ${esc(lastChange(n))}</span>`,
    kb && `<span>${link(`${kb}#${skillsawPane(n.key)}`, 'Knowledge base')}</span>`,
    p.url && `<span>${link(p.url, 'Docs')}</span>`,
  ].filter(Boolean)
  const rows = kindOrder()
    .map((kind) => {
      const of = docs.filter((d) => d.kind === kind)
      if (!of.length && !CORE_KINDS.includes(kind)) return ''
      const items = of.map((d) => {
        // The lead of a page often repeats the lead of its project: show it only when it differs.
        const lead = d.summary && d.summary !== n.summary ? d.summary : ''
        const sub = [lead, sentence([d.facts, lastChange(d) && `changed ${lastChange(d)}`])].filter(Boolean).join(' ')
        const replaced = replacedBy(p, d, from)
        const old = OLD_STATES.includes(d.state)
        return `<li${old ? ' data-old' : ''}>${link(pageHref(p, d, from), d.title)} <span class="tag">${esc(d.status)}</span>${sub || replaced ? `<p>${esc(sub)}${replaced}</p>` : ''}</li>`
      })
      const body = items.length ? `<ul>${items.join('')}</ul>` : '<p class="kb-none">None yet</p>'
      return `<div class="kb-row" data-kind="${esc(kind)}"><h3>${esc(sk.KINDS[kind].title)}</h3>${body}</div>`
    })
    .filter(Boolean)
    .join('\n')
  const id = paneId(p, n)
  return `<section class="kb-pane" id="${esc(id)}" aria-labelledby="${esc(id)}-h">
<p class="kb-path"><a href="#${esc(toolId(p))}">${logo(p)}${esc(p.name)}</a> › ${esc(g.title)}</p>
<h2 id="${esc(id)}-h">${esc(n.title)}</h2>
<p class="kb-tags">${tags.join('')}</p>${n.summary ? `\n<p class="kb-lead">${esc(n.summary)}</p>` : ''}
${rows}
</section>`
}

/** The row of one project in the tools pane: its root pages, or why it has none. */
function toolRow(p, from) {
  const roots = p.groups.flatMap((g) => g.nodes)
  const kb = kbHref(p, from)
  let body
  if (!roots.length) {
    const why = p.problem ? `Not read: ${p.problem}.` : 'No skillsaw pages yet.'
    body = `<p class="kb-none">${esc(why)}</p>${p.url ? `\n<p class="kb-note">${link(p.url, 'Docs')}</p>` : ''}`
  } else {
    const items = roots.map((n) => {
      const sub = [n.summary, sentence([childCounts({ children: flatten(n) }), lastChange(n) && `changed ${lastChange(n)}`])]
      return `<li>${link(`#${paneId(p, n)}`, n.title)} <span class="tag">${esc(n.status)}</span><p>${esc(sub.filter(Boolean).join(' '))}</p></li>`
    })
    const links = [plural(walk(p.groups).length, 'page'), kb && link(kb, 'Knowledge base'), p.url && link(p.url, 'Docs')]
    body = `<ul>${items.join('')}</ul>\n<p class="kb-note">${links.filter(Boolean).join(' · ')}</p>`
  }
  return `<div class="kb-row wb-tool" id="${esc(toolId(p))}" data-project="${esc(p.slug)}"><h3>${logo(p)}${esc(p.name)}</h3><div>
${body}
</div></div>`
}

/** The sections of the Workbench page, in its order. A project with no kind goes last, under "Other". */
const KINDS = [
  ['library', 'Libraries'],
  ['app', 'Apps'],
  ['tooling', 'Tooling'],
]

/** The rows of the tools pane under Libraries, Apps and Tooling. A kind with no project has no heading. */
function kindGroups(projects, from) {
  const known = KINDS.map(([kind]) => kind)
  return [...KINDS, ['other', 'Other']]
    .map(([kind, title]) => {
      const of = projects.filter((p) => (known.includes(p.kind) ? p.kind : 'other') === kind)
      if (!of.length) return ''
      return `<div class="wb-kind" data-kind="${kind}"><h3 class="wb-kind-head">${esc(title)} <span>${of.length}</span></h3>
${of.map((p) => toolRow(p, from)).join('\n')}
</div>`
    })
    .filter(Boolean)
    .join('\n')
}

/** The tree of the side column, which base.js of skillsaw draws into nav.toc: each project with pages,
 * its root pages, and the documents under each. `tool` and `logo` are for the JS of this page. */
function navData(projects, from) {
  return {
    here: TREE_KEY,
    kb: '#',
    groups: projects
      .filter((p) => walk(p.groups).length)
      .map((p) => ({
        title: p.name,
        tool: toolId(p),
        logo: Boolean(logo(p)),
        slug: p.slug,
        projects: p.groups.flatMap((g) =>
          g.nodes.map((n) => ({
            title: n.title,
            href: `#${paneId(p, n)}`,
            docs: flatten(n).map((d) => ({
              key: `${p.slug}/${d.key}`,
              label: sk.KINDS[d.kind]?.label ?? d.kind,
              title: d.title,
              href: pageHref(p, d, from),
            })),
          })),
        ),
      })),
  }
}

export const CSS = `.wb-logo{display:inline-block;flex:0 0 auto;width:20px;height:20px;margin-right:var(--space-2);vertical-align:-5px;background:center/contain no-repeat}
.kb-path a{color:var(--muted);text-decoration:none}.kb-path a:hover{color:var(--accent-strong);text-decoration:underline}
.kb-path .wb-logo{width:14px;height:14px;margin-right:4px;vertical-align:-2px}
.kb-pane,.wb-tool{scroll-margin-top:96px}
.wb-tool>h3{display:flex;align-items:flex-start}
.wb-tool .kb-note{margin:var(--space-2) 0 0}
.wb-kind-head{margin:var(--space-6,1.5rem) 0 var(--space-2);color:var(--ink-3,var(--muted));font-size:.8rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase}
.wb-kind-head span{font-family:var(--font-mono,ui-monospace,monospace);letter-spacing:0}
.toc .sk-tree .sk-group-title a{display:flex;align-items:center;padding:0;font:inherit;color:inherit;text-decoration:none}
.toc .sk-tree .sk-group-title a:hover{color:var(--accent-strong)}
.sk-group-title .wb-logo{width:14px;height:14px;margin-right:6px}
#whats-new td:nth-child(2){white-space:nowrap}
.sk-crumbs{max-width:1180px;margin:0 auto;padding:12px max(16px,env(safe-area-inset-left,0px)) 0;font-size:13px;color:var(--muted)}
.sk-crumbs ol{display:flex;flex-wrap:wrap;gap:4px;list-style:none;margin:0;padding:0}
.sk-crumbs li+li::before{content:"\\203A";margin-right:4px;color:var(--muted)}
.sk-crumbs a{color:var(--accent);text-decoration:none}.sk-crumbs a:hover{text-decoration:underline}
.sk-crumbs [aria-current]{color:var(--muted)}
.sk-top .sk-crumbs{max-width:none;margin:0;padding:0;min-width:0}`

// base.js of skillsaw draws the side column on DOMContentLoaded, and tree.js shows one pane by the
// #hash. This script comes after both: it gives each project of the side column its logo and a link
// to its row in the tools pane. A #hash of a row shows the tools pane (tree.js), then the row.
const JS = `(() => {
  function start() {
    const data = document.querySelector('script.sk-nav');
    const heads = [...document.querySelectorAll('nav.toc .sk-group-title')];
    if (data && heads.length) {
      const groups = JSON.parse(data.textContent).groups;
      heads.forEach((h, i) => {
        const g = groups[i];
        if (!g || !g.tool) return;
        const a = document.createElement('a');
        a.href = '#' + g.tool;
        if (g.logo) {
          const logo = document.createElement('span');
          logo.className = 'wb-logo';
          logo.dataset.project = g.slug;
          a.append(logo);
        }
        a.append(h.textContent);
        h.replaceChildren(a);
      });
    }
    const row = () => {
      const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (el && !el.classList.contains('kb-pane')) el.scrollIntoView();
    };
    addEventListener('hashchange', row);
    row();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();`

const STYLE = /<!-- skillsaw:style -->[\s\S]*?<!-- \/skillsaw:style -->/
const SCRIPT = /<!-- skillsaw:script -->[\s\S]*?<!-- \/skillsaw:script -->/
const asset = (...parts) => readFileSync(sk.assetDir(...parts), 'utf8')

/** The livery of the Workbench: the name, the logo and the accent of ember-workbench/site.css. */
export const LIVERY = {
  ...sk.DEFAULT_LIVERY,
  name: 'Ember Workbench',
  logo: 'ember-workbench/images/logo.svg',
  accent: '#c2410c',
  accentDark: '#fb923c',
  fontSans: 'Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
}

/** The search palette: its CSS, and its scripts (the engine, then the palette). */
const local = (name) => readFileSync(join(HERE, name), 'utf8')

/** Fills the two runtime blocks as `buildText` of skillsaw does, with the livery of the Workbench. */
/** The logo of each project, for `.wb-logo[data-project]` in the side column and the palette. */
export function logoCss(projects) {
  return projects
    .filter((p) => existsSync(join(LOGOS, `${p.slug}.svg`)))
    .map((p) => {
      const svg = Buffer.from(sk.safeSvg(readFileSync(join(LOGOS, `${p.slug}.svg`), 'utf8'))).toString('base64')
      return `.wb-logo[data-project="${p.slug}"]{background-image:url("data:image/svg+xml;base64,${svg}")}`
    })
}

function fill(text, projects, searchConf, embed = false) {
  const logos = logoCss(projects)
  // In the bundle the overview is a page of the viewer, which has the search palette: the page has
  // none, and it marks embed mode in its head, as each skillsaw page of the bundle does.
  const css = [sk.liveryCss(LIVERY), asset('runtime', 'base.css'), asset('tree', 'tree.css'), CSS, ...(embed ? [] : [local('palette.css')]), ...logos]
  const head = embed ? `<script>\n${sk.inlineJs(asset('runtime', 'embed-head.js'))}</script>` : ''
  const style = `<!-- skillsaw:style --><link rel="icon" href="${sk.faviconUri(LIVERY, SITE)}">${head}<style>\n${css.join('\n')}</style><!-- /skillsaw:style -->`
  const data = `window.SKILLSAW=${sk.inlineJson({ brand: sk.logoMarkup(LIVERY, SITE), name: LIVERY.name })}`
  // With no search files (WB_SEARCH), the palette searches the titles of the pages in the side column.
  const conf = searchConf ? [`window.WB_SEARCH=${sk.inlineJson(searchConf)}`] : []
  // As in a skillsaw page: the Markdown view after base.js, and the share control last.
  const scripts = [
    data,
    asset('runtime', 'base.js'),
    asset('runtime', 'markdown.js'),
    asset('tree', 'tree.js'),
    JS,
    ...(embed ? [] : [...conf, local('search-core.js'), local('palette.js')]),
    asset('runtime', 'share.js'),
  ]
  const script = `<!-- skillsaw:script -->${scripts.map((s) => `<script>\n${sk.inlineJs(s)}</script>`).join('\n')}<!-- /skillsaw:script -->`
  return text.replace(STYLE, () => style).replace(SCRIPT, () => script)
}

/**
 * The text of the Workbench page. It writes nothing. `pub` adds the canonical link and the crumbs.
 * `searchConf` gives the URLs of the search files (see `searchFiles`).
 */
export function render(projects, from, family = readJson(FAMILY, {}), pub = false, searchConf = null, { embed = false } = {}) {
  if (pub) projects = projects.map(publicView)
  const all = projects.flatMap((p) => walk(p.groups).map((n) => ({ p, n })))
  const feed = whatsNew(all.flatMap(({ p, n }) => n.changes.map((c) => ({ ...c, p, n }))))
  const full = projects.filter((p) => walk(p.groups).length)
  const empty = projects.length - full.length
  const name = family.workbench?.name ?? 'Ember Workbench'
  const owner = family.holder?.name ?? 'Ember Workbench'
  const changed = feed[0]?.date ?? ''
  const lead =
    `${plural(all.length, 'page')} in ${plural(full.length, 'project')}.` +
    (empty ? ` ${empty} more ${empty === 1 ? 'project has' : 'projects have'} no pages yet.` : '')
  const tools = `<section class="kb-pane" id="tools" aria-labelledby="tools-h">
<p class="kb-path">Knowledge base</p>
<h2 id="tools-h">${esc(name)}</h2>
<p class="kb-tags"><span class="tag">Current</span><span>${esc(owner)}</span>${changed ? `<span>Changed ${esc(changed)}</span>` : ''}</p>
<p class="kb-lead">${esc(lead)}</p>
${kindGroups(projects, from)}
</section>`
  const panes = projects.flatMap((p) => p.groups.flatMap((g) => g.nodes.map((n) => paneHtml(p, g, n, from))))
  // The Share button has only the public link, as a skillsaw page: a claude.ai link in the page
  // would change the page that a publish sent.
  const share = { key: TREE_KEY, title: `${name} knowledge base`, publicBase: PUBLIC.base, links: [{ kind: 'public', url: PUBLIC.url }] }
  const crumbs = pub
    ? `<nav class="sk-crumbs" aria-label="Breadcrumb"><ol><li><a href="${esc(PUBLIC.home)}">${esc(name)}</a></li><li><span aria-current="page">Knowledge base</span></li></ol></nav>`
    : ''
  const values = {
    MARK,
    TITLE: esc(name),
    LEAD: esc(lead),
    OWNER: esc(owner),
    PANES: [tools, ...panes].join('\n'),
    FEED: feed
      .map((r) => `<tr><td>${esc(r.date)}</td><td>${esc(r.p.name)}</td><td>${link(pageHref(r.p, r.n, from), r.n.title)}</td><td>${esc(r.author)}</td><td>${esc(r.change)}</td></tr>`)
      .join('\n'),
    CHANGED: esc(changed),
    COUNT: esc(`${plural(all.length, 'page')} in ${plural(projects.length, 'project')}`),
    HEAD: pub
      ? `<link rel="canonical" href="${esc(PUBLIC.url)}">\n<meta name="description" content="${esc(`The plans, the PRDs and the architecture decisions of each ${name} tool, in one tree.`)}">`
      : '',
    CRUMBS: `<!-- skillsaw:crumbs -->${crumbs}<script type="application/json" class="sk-nav">${sk.inlineJson(navData(projects, from))}</script><script type="application/json" class="sk-share">${sk.inlineJson(share)}</script><!-- /skillsaw:crumbs -->`,
  }
  // One pass with a callback: a value that has `__X__` in it is not filled again.
  const text = readFileSync(join(HERE, 'template.html'), 'utf8').replace(/__([A-Z]+)__/g, (all, k) => values[k] ?? all)
  return fill(text, projects, searchConf, embed)
}

const hash12 = (data) => createHash('sha256').update(data).digest('hex').slice(0, 12)

/**
 * The search files of the page, in search/ next to it: index.json, vectors.bin and (for a page that is
 * not in the folder of the model) a copy of model.bin. Each URL has the hash of the file, so a browser
 * never mixes a new index with old vectors. With no model, the page has full text search only.
 */
export function searchFiles(projects, out, pub = false) {
  const dir = join(dirname(out), SEARCH_DIR)
  const pages = projects.flatMap((p) =>
    walk(p.groups).map((n) => ({ project: p.slug, kind: n.kind, title: n.title, status: n.status, href: pageHref(p, n, out), sections: n.sections ?? [] })),
  )
  const kinds = Object.fromEntries(Object.entries(sk.KINDS).map(([k, v]) => [k, v.label ?? k]))
  const index = search.searchIndex({ projects: projects.map((p) => ({ slug: p.slug, name: p.name, href: `#${toolId(p)}` })), kinds, pages })
  const files = [['index.json', Buffer.from(JSON.stringify(index))]]
  const conf = { index: `${SEARCH_DIR}/index.json?v=${hash12(files[0][1])}`, pages: pages.length, sections: index.chunks.length }
  if (!existsSync(MODEL_FILE)) {
    if (pub) throw new Error(`no search model at ${MODEL_FILE}: run \`node workbench-tree.mjs model\``)
    console.error(`warning: no search model at ${tilde(MODEL_FILE)}, so the page has full text search only: run \`node workbench-tree.mjs model\``)
    return { dir, files, conf, index }
  }
  const modelBytes = readFileSync(MODEL_FILE)
  const vectors = Buffer.from(search.searchVectors(search.loadModel(MODEL_FILE), index))
  files.push(['vectors.bin', vectors])
  if (resolve(dir, 'model.bin') !== MODEL_FILE) files.push(['model.bin', modelBytes])
  Object.assign(conf, {
    vectors: `${SEARCH_DIR}/vectors.bin?v=${hash12(vectors)}`,
    model: `${SEARCH_DIR}/model.bin?v=${hash12(modelBytes)}`,
    modelBytes: modelBytes.length,
  })
  return { dir, files, conf, index }
}

/** Writes a file only when its content changes, so a build with no change changes no file. */
function writeIfChanged(file, data) {
  if (existsSync(file) && Buffer.compare(readFileSync(file), Buffer.from(data)) === 0) return false
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, data)
  return true
}

/**
 * The tree as data: the `index.json` that the Lumberyard server reads (server/src/index-source.ts).
 * Like `render`, it writes nothing, and the same projects give the same data on each day.
 */
export function indexOf(projects, from, family = readJson(FAMILY, {}), pub = false) {
  const pages = []
  const out = projects.map((p) => ({
    slug: p.slug,
    repo: p.repo,
    name: p.name,
    docs: p.url ?? '',
    pagesUrl: p.pagesUrl ?? '',
    kb: kbHref(p, from),
    problem: p.problem ?? '',
    groups: p.groups.map((g) => {
      const ids = []
      const visit = (nodes, parent) =>
        nodes.forEach((n) => {
          const id = `${p.slug}/${n.key}`
          ids.push(id)
          pages.push({
            id,
            project: p.slug,
            key: n.key,
            kind: n.kind,
            title: n.title,
            status: n.status,
            state: n.state,
            owner: n.owner,
            summary: n.summary,
            date: n.date,
            url: pageHref(p, n, from),
            parent,
            group: g.title,
            sections: n.anchors ?? [],
            sha256: n.sha256 ?? '',
            changes: n.changes,
          })
          visit(n.children, id)
        })
      visit(g.nodes, null)
      return { id: g.id, title: g.title, summary: g.summary, pages: ids }
    }),
  }))
  const changed = pages.flatMap((page) => page.changes.map((c) => c.date)).filter((d) => DATE.test(d)).sort().at(-1) ?? ''
  return { version: INDEX_VERSION, generator: GENERATOR, name: family.workbench?.name ?? 'Ember Workbench', url: pub ? PUBLIC.url : null, changed, projects: out, pages }
}

/** The `generator` of an index file, or '' when the file is not such an index. */
function indexGenerator(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'))?.generator ?? ''
  } catch {
    return ''
  }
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
  const index = join(dirname(out), INDEX)
  if (existsSync(index) && indexGenerator(index) !== GENERATOR)
    throw new Error(`${index} is not an index of workbench-tree: give a different --out`)
  let projects = loadProjects(list).map(readProject)
  if (pub) {
    projects = projects.map(publicView)
    const problems = projects.filter((p) => p.problem).map((p) => `${p.name}: ${p.problem}`)
    if (problems.length) throw new Error(`not read: ${problems.join('; ')}`)
    const missing = projects.flatMap((p) => [
      ...walk(p.groups).filter((n) => !HTTP.test(pageHref(p, n, out))).map((n) => `${p.name} ${n.key}`),
      ...(p.kb && !HTTP.test(kbHref(p, out)) ? [`${p.name} ${TREE_KEY}`] : []),
    ])
    if (missing.length)
      throw new Error(`no URL for: ${missing.join(', ')}. Set tracker.pagesUrl in .skillsaw/config.json of the project, or publish the page`)
  } else for (const p of projects) if (p.problem) console.error(`warning: ${p.name}: ${p.problem}`)
  const found = searchFiles(projects, out, pub)
  const text = render(projects, out, undefined, pub, found.conf)
  writeIfChanged(out, text)
  writeIfChanged(index, `${JSON.stringify(indexOf(projects, out, undefined, pub), null, 2)}\n`)
  for (const [name, data] of found.files) writeIfChanged(join(found.dir, name), data)
  const pages = projects.reduce((sum, p) => sum + walk(p.groups).length, 0)
  return { out, index, projects, pages, sections: found.index.chunks.length, vectors: Boolean(found.conf.vectors) }
}

/** Writes model.bin from the files of the model: from Hugging Face, or from the folder `from`. */
export async function writeModel({ from } = {}) {
  const bin = search.packModel(await search.fetchModel(from))
  writeIfChanged(MODEL_FILE, bin)
  return `${tilde(MODEL_FILE)}: ${search.MODEL.name}, ${(bin.length / 1e6).toFixed(1)} MB`
}

/** The tree as text: the Workbench, then each project, its groups and `<key>  <state>  <title>`. */
export function show({ projects: list = DEFAULTS.projects, links = false } = {}) {
  const lines = ['Ember Workbench']
  for (const p of loadProjects(list).map(readProject)) {
    const pages = walk(p.groups).length
    lines.push(`  ${p.name}  ${p.problem || (pages ? tilde(p.checkout) : 'no pages')}`)
    const visit = (nodes, depth) => {
      for (const n of nodes) {
        const where = links ? `  ${teamUrl(p, n.key) ?? (p.pagesUrl ? hrefFor({ pagesUrl: p.pagesUrl, root: p.checkout, file: n.file }) : n.file)}` : ''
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
    rows.push(...projectRows(p.slug, p.checkout, r.out, p.published))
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
    if (['--strict', '--links', '--public', '--json', '--vectors', '--help', '-h'].includes(a)) flags[a.replace(/^-+/, '')] = true
    else if (['--projects', '--out', '--url', '--from', '--slug'].includes(a)) {
      if (argv[i + 1] === undefined) throw new Error(`${a} needs a value`)
      flags[a.slice(2)] = argv[++i]
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`)
    else rest.push(a)
  }
  return { flags, rest }
}

async function main(argv) {
  const { flags, rest } = parseArgv(argv)
  const [action, ...args] = rest
  const opts = { projects: flags.projects ? resolve(flags.projects) : DEFAULTS.projects, out: flags.out ? resolve(flags.out) : DEFAULTS.out }
  if (action === 'build') {
    const { out, index, projects, pages, sections, vectors } = build({ ...opts, out: flags.out ? opts.out : undefined, public: flags.public })
    const full = projects.filter((p) => walk(p.groups).length)
    console.log(`${tilde(out)}: ${plural(pages, 'page')} in ${plural(full.length, 'project')}`)
    console.log(`${tilde(index)}: the same tree as data`)
    console.log(`  search: ${plural(sections, 'section')}, ${vectors ? 'full text and vectors' : 'full text only'}`)
    for (const p of full) console.log(`  ${p.name}: ${walk(p.groups).length}`)
  } else if (action === 'show') console.log(show({ ...opts, links: flags.links }).join('\n'))
  else if (action === 'check') {
    const { ok, lines } = check({ ...opts, strict: flags.strict })
    console.log(lines.join('\n'))
    if (!ok) process.exitCode = 1
  } else if (action === 'stale') {
    const rows = stale(opts)
    console.log(rows.length ? rows.map((r) => r.join('  ')).join('\n') : 'none')
  } else if (action === 'bundle') {
    const b = await import('./bundle.mjs')
    const dir = flags.out ? resolve(flags.out) : b.BUNDLE_DIR
    const plan = b.planBundle({ projects: opts.projects, vectors: !!flags.vectors })
    b.writeBundle(dir, plan)
    const list = b.listing(dir, plan)
    if (flags.json) console.log(JSON.stringify(list, null, 2))
    else {
      const changed = list.files.filter((f) => f.changed).length
      console.log(`${tilde(dir)}: ${plural(plan.pages, 'page')}, ${plural(list.files.length, 'file')}, ${(list.bytes / 1e6).toFixed(1)} MB`)
      console.log(list.url ? `  ${changed} changed since the publish at ${list.url}, ${list.remove.length} to remove` : '  not published yet: publish all files as a new artifact')
    }
    for (const w of plan.warnings) console.error(`warning: ${w}`)
  } else if (action === 'where') {
    const b = await import('./bundle.mjs')
    console.log(JSON.stringify(b.whereIs(args[0], { projects: opts.projects }), null, 2))
  } else if (action === 'joinery') {
    if (!flags.from) throw new Error('joinery needs --from <a Joinery checkout>')
    const j = await import('./joinery.mjs')
    const from = resolve(flags.from)
    const css = j.joineryParts(join(from, 'packages/ember/dist'), `ember-joinery ${j.headOf(from)}`.trim())
    writeFileSync(join(HERE, 'joinery-parts.css'), css)
    console.log(`${tilde(join(HERE, 'joinery-parts.css'))}: ${(css.length / 1e3).toFixed(0)} kB`)
  } else if (action === 'publish-record' && args[0] === WORKBENCH && args[1] === 'bundle') {
    const b = await import('./bundle.mjs')
    console.log(b.recordBundle({ url: flags.url, slug: flags.slug, dir: flags.out ? resolve(flags.out) : b.BUNDLE_DIR }))
  } else if (action === 'publish-record') {
    console.log(publishRecord({ ...opts, project: args[0], key: args[1], url: flags.url }))
  } else if (action === 'model') {
    console.log(await writeModel({ from: flags.from ? resolve(flags.from) : undefined }))
  } else {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].replace(/^#!.*\n/, '').replace(/^\/\/ ?/gm, ''))
    if (action && !flags.help) process.exitCode = 2
  }
}

// No top-level await: bundle.mjs imports this module, and a module that waits on its own import never ends.
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`\x1b[1;31m✗ ${e.message}\x1b[0m`)
    process.exit(1)
  })
}
