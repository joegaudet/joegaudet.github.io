// bundle.mjs: the Ember Workbench knowledge base as one claude.ai artifact, which installs as a
// desktop app and takes comments (docs/prd/2026-12-05-kb-desktop-comments, FR-1 and FR-2).
//
// `node workbench-tree.mjs bundle [--out DIR] [--json]` writes the folder (out/bundle/):
//   index.html          the viewer of skillsaw with the app layer: the tree of all the tools, the
//                       search palette (⌘K), the desktop app, the comments, and the links Open in
//                       app and Open in Claude Code (app.js, app.css, the Joinery parts)
//   tree.json           the data of the viewer; `workbench` has the link of the artifact and the repos
//   index.md, llms.txt  the map of the pages, for an agent
//   overview.html       the Workbench page in embed mode: the overview of the viewer
//   <slug>/…            the bundle of `skillsaw publish tree` of each project: its knowledge base page
//                       (overview.html), its kind indexes and its pages. Each HTML file gets parts.js,
//                       the page side of the comments
//   assets/             the runtime, one time, by hash. Mermaid comes from jsDelivr at the version
//                       of the page, so the bundle does not carry 3.5 MB for each project
//   search/             the files of the palette, whose links are routes of the viewer. The model
//                       and the vectors of the vector search go in only with --vectors
//
// bundle-record.json (git tracks it) has the link of the artifact and the hash of each file that
// was published, so a later publish goes to the same artifact (its comments stay) and sends only
// the files that changed.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, posix, relative, resolve } from 'node:path'
import { importSkillsaw } from './skillsaw.mjs'
import * as search from './search-build.mjs'
import {
  DEFAULTS,
  FAMILY,
  HERE,
  MODEL_FILE,
  SITE,
  TREE_KEY,
  WORKBENCH,
  findProject,
  loadProjects,
  logoCss,
  paneId,
  plural,
  readJson,
  readProject,
  render,
  skillsaw,
  toolId,
  walk,
} from './workbench-tree.mjs'

// Skillsaw comes from its checkout, not from npm (skillsaw.mjs).
const sk = await importSkillsaw()

export const BUNDLE_DIR = join(HERE, 'out/bundle')
export const RECORD_FILE = join(HERE, 'bundle-record.json')
/** The key of the bundle in `publish-record workbench bundle`. */
export const BUNDLE_KEY = 'bundle'
/** The repo of this site and of workbench-tree. Open in Claude Code opens it with the repo of the page. */
export const HOME_REPO = 'joegaudet/joegaudet.github.io'
/** The anchor of the overview: workbench/tree#<pane>. */
export const OVERVIEW_KEY = `${WORKBENCH}/${TREE_KEY}`
export const TITLE = 'Ember Workbench knowledge base'
const MARK = '<meta name="workbench-bundle" content="1">'
/** The desktop permissions of the app: the global shortcut and the menu bar item (FR-4). */
export const MANIFEST = { permissions: ['shortcuts', 'menu-bar'] }
export const ROOT_FILES = ['index.html', 'tree.json', 'index.md', 'llms.txt']
const CDN = 'https://cdn.jsdelivr.net/npm'
/** The vendor scripts that come from jsDelivr: each is in the allow list of claude.ai artifacts. */
const VENDOR = ['mermaid']
const HTTP = /^https?:\/\//
const STYLE = /<!-- skillsaw:style -->[\s\S]*?<!-- \/skillsaw:style -->/
const SCRIPT = /<!-- skillsaw:script -->[\s\S]*?<!-- \/skillsaw:script -->/
/** The line of viewer.js that lists the anchors of the overview. The bundle adds the Workbench panes. */
const ANCHORS = "const anchors = new Set(['whats-new'])"
/** The order of the layers of the app: its reset (app.css) under the Joinery parts, as Tailwind's preflight is. */
const LAYERS = '@layer wb-preflight, joinery;'

export const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const hash12 = (data) => sha256(data).slice(0, 12)
const local = (name) => readFileSync(join(HERE, name), 'utf8')
const isHtml = (as) => /\.html?$/i.test(as)
/** `../` for each folder of a path in the bundle, so a link from it reaches the root. */
const up = (as) => '../'.repeat(as.split('/').length - 1)

/** The commands that build and check a page of each kind (`where`), in the folder of the page. */
const COMMANDS = {
  'one-pager': ['one-pager build', 'one-pager check'],
  prd: ['prd build', 'prd check'],
  adr: ['adr build', 'adr check'],
  walkthrough: ['walkthrough build', 'walkthrough check'],
  'design-review': ['review build', 'review check'],
}

// ---- one project ----

/** The bundle of one project, from `skillsaw publish tree` in its checkout, in a folder under `tmp`. */
function projectBundle(p, tmp) {
  const out = join(tmp, p.slug)
  const r = skillsaw(p.checkout, ['publish', 'tree', '--assets', 'files', '--out', out, '--json'])
  if (r.status !== 0) throw new Error(`${p.name}: skillsaw publish tree: ${r.err || r.out}`)
  const listing = JSON.parse(r.out)
  const data = JSON.parse(readFileSync(join(out, 'tree.json'), 'utf8'))
  return { listing, data }
}

/** The vendor script of a page (`<!-- mermaid 11.17.2: its licence … --><script src="…">`) from jsDelivr. */
export function vendorToCdn(html) {
  return html.replace(
    /<!-- ([a-z][\w.-]*) (\d+\.\d+\.\d+): its licence is in [^>]*?-->\s*<script src="(?:\.\.\/)*assets\/[0-9a-f]+-([\w.-]+)\.min\.js"><\/script>/g,
    (all, lib, version, file) =>
      VENDOR.includes(lib) && file === lib ? `<script src="${CDN}/${lib}@${version}/dist/${lib}.min.js" crossorigin="anonymous"></script>` : all,
  )
}

/**
 * One HTML file of a project bundle, moved under `<slug>/`: its runtime is one folder up, the redirect
 * of a page opened alone goes to the route of the Workbench viewer, and parts.js comes last.
 */
export function movePage(html, as, slug, parts) {
  // Only a link that reaches the root of the project bundle goes one folder up: a page can have an
  // assets/ folder of its own, such as the mocks of a one-pager.
  const depth = as.split('/').length - 1
  let s = vendorToCdn(html).replace(/(\b(?:src|href)=")((?:\.\.\/)*)assets\//g, (all, a, dots) =>
    dots.length / 3 === depth ? `${a}../${dots}assets/` : all,
  )
  s = s
    .replace(/location\.replace\("((?:\.\.\/)*)index\.html"\+"#([^"]+)"/, (all, dots, link) => `location.replace("../${dots}index.html"+"#${slug}-${link}"`)
    .replace(/location\.replace\("((?:\.\.\/)*)index\.html"\+\(p\?'#'\+p:''\)\)/, (all, dots) => `location.replace("../${dots}index.html"+"#${slug}"+(p?'--'+p:''))`)
  return withParts(s, `${slug}/${as}`, parts)
}

/** Puts parts.js (the page side of the comments) last in the body of a file of the bundle. */
export function withParts(html, as, parts) {
  const tag = `<script src="${up(as)}assets/${parts}"></script>\n`
  const at = html.lastIndexOf('</body>')
  return at === -1 ? html + tag : html.slice(0, at) + tag + html.slice(at)
}

/** Links to a public URL of a page of the bundle become links to the page in the bundle. */
export function localLinks(html, as, byUrl) {
  if (!byUrl.size) return html
  return html.replace(/(\bhref=")(https?:\/\/[^"#?]+)([?#][^"]*)?"/g, (all, a, url, rest = '') => {
    const target = byUrl.get(url)
    if (!target) return all
    const rel = posix.relative(posix.dirname(as), target) || posix.basename(target)
    return `${a}${rel}${rest}"`
  })
}

// ---- the viewer ----

/** The viewer page, with the app layer, before its scripts and styles move to assets/. */
function viewerPage(data, conf, projects) {
  let viewerJs = readFileSync(sk.assetDir('tree', 'viewer.js'), 'utf8')
  if (!viewerJs.includes(ANCHORS)) throw new Error(`the viewer.js of skillsaw has no "${ANCHORS}": update bundle.mjs for the new viewer`)
  viewerJs = viewerJs.replace(ANCHORS, "const anchors = new Set(['whats-new'].concat(data.anchors || []))")
  const example = data.groups.flatMap((g) => g.projects.flatMap((p) => p.docs)).find((d) => d.md)?.md ?? 'skillsaw/prd/slug/index.md'
  const manifest = `<script type="application/json" id="claude-artifacts-manifest">${JSON.stringify(MANIFEST)}</script>`
  const template = readFileSync(sk.assetDir('tree', 'viewer.html'), 'utf8')
    .replace('__MARK__', () => `${MARK}\n    ${manifest}`)
    .replaceAll('__TITLE__', () => sk.escapeHtml(data.title))
    .replace('__DATA__', () => sk.inlineJson(data))
    .replace('__EXAMPLE__', () => sk.escapeHtml(example))
  return sk.buildText(template, {
    root: SITE,
    markdown: false,
    css: [readFileSync(sk.assetDir('tree', 'viewer.css'), 'utf8'), ...logoCss(projects), local('palette.css'), LAYERS, local('joinery-parts.css'), local('app.css')],
    js: [
      viewerJs,
      readFileSync(sk.assetDir('runtime', 'share.js'), 'utf8'),
      `window.WB_SEARCH=${sk.inlineJson(conf)}`,
      local('search-core.js'),
      local('palette.js'),
      local('app.js'),
    ],
  })
}

/** Each inline script and style of the runtime blocks becomes a file of assets/, named by its hash. */
function externalize(html, put) {
  const file = (text, ext) => {
    const name = `assets/${hash12(text)}.${ext}`
    put(name, text)
    return name
  }
  const move = (block) =>
    block
      .replace(/<script>\n([\s\S]*?)<\/script>/g, (all, js) => `<script src="${file(js, 'js')}"></script>`)
      .replace(/<style>\n([\s\S]*?)<\/style>/g, (all, css) => `<link rel="stylesheet" href="${file(css, 'css')}">`)
  return html.replace(STYLE, move).replace(SCRIPT, move)
}

/** The map of the pages as Markdown: index.md and llms.txt. */
function mapText(data) {
  const lines = [
    `# ${data.title}`,
    '',
    'The plans, the requirements and the decisions of each Ember Workbench tool. Each line is a page, with the path of its Markdown in this bundle. A PRD also has items/<id>.md, the context of one work item. tree.json has the tree as JSON.',
    '',
    'A comment on a page names its place as an anchor: `<project>/<kind>/<page>#<part>`, for example `skillsaw/prd/2026-12-04-kb-bundle#FR-4`. `node ember-workbench/_tree/workbench-tree.mjs where <anchor>` in the repo joegaudet/joegaudet.github.io gives the repo and the file of the anchor.',
  ]
  for (const g of data.groups) {
    lines.push('', `## ${g.title}`, '')
    for (const p of g.projects)
      for (const d of p.docs) lines.push(`${'  '.repeat(d.depth)}- ${d.label}: ${d.title} (${d.status}) — ${d.md ?? d.path}`)
  }
  return lines.join('\n') + '\n'
}

/** Every link from a file of the bundle to assets/ and every page of the data must be in the bundle. */
function precheck(files, data) {
  const missing = []
  for (const [as, body] of files) {
    if (!isHtml(as)) continue
    const html = String(body)
    for (const m of html.matchAll(/\b(?:src|href)="((?:\.\.\/)*assets\/[^"#?]+)"/g)) {
      const target = posix.normalize(posix.join(posix.dirname(as), m[1]))
      // The runtime is at the root. Another assets/ path is the page's own, or text in an example.
      if (target.startsWith('assets/') && !files.has(target)) missing.push(`${as} → ${m[1]}`)
    }
  }
  const pages = [...data.groups.flatMap((g) => g.projects.flatMap((p) => p.docs)), ...data.indexes]
  for (const d of pages) {
    if (!files.has(d.path)) missing.push(`page ${d.key} → ${d.path}`)
    if (d.md && !files.has(d.md)) missing.push(`page ${d.key} → ${d.md}`)
  }
  if (missing.length) throw new Error(`the bundle has links to files it does not have:\n  ${missing.slice(0, 20).join('\n  ')}`)
}

// ---- the plan ----

/**
 * The bundle in memory: { files (path in the bundle → text or bytes), data (the viewer data), pages,
 * warnings }. It writes nothing but the folders of `skillsaw publish tree`, in a temporary folder.
 */
export function planBundle({ projects: list = DEFAULTS.projects, record = readRecord(), family = readJson(FAMILY, {}), vectors = false } = {}) {
  const all = loadProjects(list).map(readProject)
  const projects = all.filter((p) => !p.problem && walk(p.groups).length)
  const warnings = all.filter((p) => p.problem).map((p) => `${p.name}: not in the bundle: ${p.problem}`)
  const files = new Map()
  const put = (as, body) => {
    if (as.startsWith('assets/') && files.has(as) && Buffer.compare(Buffer.from(files.get(as)), Buffer.from(body)) !== 0)
      throw new Error(`two projects have different files at ${as}`)
    files.set(as, body)
  }
  const parts = `${hash12(local('parts.js'))}.js`
  put(`assets/${parts}`, local('parts.js'))

  const tmp = mkdtempSync(join(tmpdir(), 'workbench-bundle-'))
  const groups = []
  const indexes = []
  const anchors = new Set(['tools'])
  const byUrl = new Map()
  const vendor = new Set()
  let cli = ''
  try {
    for (const p of projects) {
      const { listing, data } = projectBundle(p, tmp)
      cli ||= data.cli
      const slug = p.slug
      const moveDoc = (d) => ({ ...d, key: `${slug}/${d.key}`, path: `${slug}/${d.path}`, ...(d.md ? { md: `${slug}/${d.md}` } : {}), link: `${slug}-${d.link}` })
      // The public URL of each page, so a link to it from another page opens it in the viewer.
      const base = data.public ? data.public.replace(/[^/]*$/, '') : ''
      const known = (path, target) => {
        if (!base) return
        byUrl.set(base + path, target)
        if (path.endsWith('/index.html')) byUrl.set(base + path.slice(0, -'index.html'.length), target)
      }
      if (data.public) byUrl.set(data.public, `${slug}/overview.html`)
      const docs = []
      groups.push({
        id: slug,
        title: p.name,
        projects: data.groups.flatMap((g) =>
          g.projects.map((pr) => {
            anchors.add(paneId(p, { key: pr.key }))
            const moved = pr.docs.map(moveDoc)
            docs.push(...moved)
            return {
              key: `${slug}/${pr.key}`,
              title: pr.title,
              pane: paneId(p, { key: pr.key }),
              docs: moved,
              ...(pr.prs?.length ? { prs: pr.prs.map((x) => ({ ...x, href: HTTP.test(x.href) ? x.href : `${slug}/${x.href}` })) } : {}),
            }
          }),
        ),
      })
      for (const d of data.groups.flatMap((g) => g.projects.flatMap((pr) => pr.docs))) known(d.path, `${slug}/${d.path}`)
      indexes.push({ key: `${slug}/${TREE_KEY}`, kind: 'tree', title: `${p.name} knowledge base`, path: `${slug}/overview.html`, link: slug })
      for (const i of data.indexes) {
        indexes.push({ ...moveDoc(i), title: `${p.name}: ${i.title}` })
        known(i.path, `${slug}/${i.path}`)
      }
      anchors.add(toolId(p))
      // The pages of the project in the bundle, for the links of the Workbench page.
      p.bundle = { pages: Object.fromEntries(docs.map((d) => [d.key.slice(slug.length + 1), d.path])), kb: `${slug}/overview.html`, docs }
      for (const f of listing.files) {
        if (ROOT_FILES.includes(f.as)) continue
        const body = readFileSync(f.path)
        if (f.as.startsWith('assets/')) {
          const name = f.as.slice('assets/'.length)
          const lib = /^[0-9a-f]+-([\w.-]+?)\.(?:min\.js|LICENSE\.txt)$/.exec(name)?.[1]
          if (lib && VENDOR.includes(lib)) vendor.add(f.as)
          else put(f.as, body)
          continue
        }
        put(`${slug}/${f.as}`, isHtml(f.as) ? movePage(body.toString('utf8'), f.as, slug, parts) : body)
      }
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
  for (const [as, body] of files) if (isHtml(as)) files.set(as, localLinks(String(body), as, byUrl))
  // A vendor file stays when a page still loads it (a version that is not on jsDelivr, say).
  for (const as of vendor) {
    const name = as.slice('assets/'.length)
    if ([...files].some(([f, b]) => isHtml(f) && String(b).includes(name))) warnings.push(`${as}: a page loads it from the bundle`)
  }

  // The Workbench page as the overview, in embed mode, with the links of the bundle.
  for (const p of projects) for (const g of p.groups) for (const n of g.nodes) anchors.add(paneId(p, n))
  const overview = render(all.map((p) => (p.bundle ? p : { ...p, bundle: { pages: {}, kb: '' } })), join(BUNDLE_DIR, 'overview.html'), family, false, null, { embed: true })
  put('overview.html', withParts(overview, 'overview.html', parts))

  // The search files of the palette, with the routes of the viewer.
  const pagesForSearch = projects.flatMap((p) =>
    walk(p.groups).flatMap((n) => {
      const d = p.bundle.docs.find((x) => x.key === `${p.slug}/${n.key}`)
      return d ? [{ project: p.slug, kind: n.kind, title: n.title, status: n.status, href: `#${d.link}`, sections: n.sections ?? [] }] : []
    }),
  )
  const kinds = Object.fromEntries(Object.entries(sk.KINDS).map(([k, v]) => [k, v.label ?? k]))
  const index = search.searchIndex({ projects: projects.map((p) => ({ slug: p.slug, name: p.name, href: `#${p.slug}` })), kinds, pages: pagesForSearch, part: '--' })
  const indexBytes = Buffer.from(JSON.stringify(index))
  put('search/index.json', indexBytes)
  const conf = { index: `search/index.json?v=${hash12(indexBytes)}`, pages: pagesForSearch.length, sections: index.chunks.length, viewer: true }
  // The model and the vectors are binary files, which a publish cannot show to a reader: they go in
  // only with --vectors. With no model the palette searches the full text, which works the same.
  if (vectors && existsSync(MODEL_FILE)) {
    const model = readFileSync(MODEL_FILE)
    const vectors = Buffer.from(search.searchVectors(search.loadModel(MODEL_FILE), index))
    put('search/vectors.bin', vectors)
    put('search/model.bin', model)
    Object.assign(conf, { vectors: `search/vectors.bin?v=${hash12(vectors)}`, model: `search/model.bin?v=${hash12(model)}`, modelBytes: model.length })
  } else if (vectors) warnings.push('no search model: the palette has full text search only. Run `node workbench-tree.mjs model`')

  const pageCount = groups.reduce((n, g) => n + g.projects.reduce((m, p) => m + p.docs.length, 0), 0)
  const data = {
    title: TITLE,
    owner: family.holder?.name ?? 'Joe Gaudet',
    lead: `${plural(pageCount, 'page')} in ${plural(groups.length, 'tool')}.`,
    up: { title: family.workbench?.name ?? 'Ember Workbench', url: 'https://ember-workbench.dev/' },
    cli,
    mode: 'files',
    ...(record.url ? { team: record.url } : {}),
    overview: 'overview.html',
    groups,
    indexes,
    anchors: [...anchors],
    workbench: {
      artifact: record.url ?? '',
      home: HOME_REPO,
      overview: OVERVIEW_KEY,
      projects: Object.fromEntries(projects.map((p) => [p.slug, { name: p.name, repo: p.repo }])),
    },
  }
  put('index.html', externalize(viewerPage(data, conf, projects), put))
  put('tree.json', JSON.stringify(data, null, 2) + '\n')
  const map = mapText(data)
  put('index.md', map)
  put('llms.txt', map)
  precheck(files, data)
  return { files, data, pages: pageCount, warnings }
}

// ---- the folder and the record ----

/** Each file under a folder, as a path with forward slashes. */
function listFiles(dir, at = '') {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const rel = at ? `${at}/${e.name}` : e.name
    return e.isDirectory() ? listFiles(join(dir, e.name), rel) : [rel]
  })
}

/** Writes the plan: the folder again, with no old file in it. */
export function writeBundle(dir, plan) {
  if (existsSync(dir) && existsSync(join(dir, 'index.html')) && !readFileSync(join(dir, 'index.html'), 'utf8').includes(MARK))
    throw new Error(`${dir} has an index.html that is not a Workbench bundle: give a different --out`)
  rmSync(dir, { recursive: true, force: true })
  for (const [as, body] of plan.files) {
    const path = join(dir, ...as.split('/'))
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, body)
  }
}

export function readRecord(file = RECORD_FILE) {
  const r = readJson(file, {})
  return { url: typeof r.url === 'string' ? r.url : '', slug: typeof r.slug === 'string' ? r.slug : '', built: r.built ?? '', files: r.files && typeof r.files === 'object' ? r.files : {} }
}

/**
 * What to publish: each file with its path in the bundle (`as`), its path on the disk and whether
 * it changed since the record. `remove` lists the recorded files that went away. With no record,
 * the publish makes a new artifact with all files.
 */
export function listing(dir, plan, record = readRecord()) {
  const files = [...plan.files.keys()].sort().map((as) => ({ as, path: join(dir, ...as.split('/')), changed: record.files[as] !== sha256(plan.files.get(as)) }))
  const bytes = [...plan.files.values()].reduce((n, b) => n + Buffer.byteLength(b), 0)
  return {
    dir,
    url: record.url,
    slug: record.slug,
    pages: plan.pages,
    bytes,
    files,
    remove: Object.keys(record.files).filter((as) => !plan.files.has(as)).sort(),
    replace: !record.url,
    warnings: plan.warnings,
  }
}

/** Records the link of the published bundle and the hash of each file in the folder as it was published. */
export function recordBundle({ url, slug = '', dir = BUNDLE_DIR, file = RECORD_FILE }) {
  if (!/^https:\/\/claude\.ai\/[^\s"'<>]+$/.test(url ?? '')) throw new Error(`--url "${url ?? ''}" must be an https://claude.ai/ URL`)
  if (!existsSync(join(dir, 'index.html')) || !readFileSync(join(dir, 'index.html'), 'utf8').includes(MARK))
    throw new Error(`${dir} is not a Workbench bundle: run \`node workbench-tree.mjs bundle\`, publish it, then record`)
  const files = Object.fromEntries(listFiles(dir).sort().map((as) => [as, sha256(readFileSync(join(dir, ...as.split('/'))))]))
  const old = readRecord(file)
  const record = { url, slug: slug || (old.url === url ? old.slug : ''), built: new Date().toISOString().slice(0, 10), files }
  writeFileSync(file, JSON.stringify(record, null, 2) + '\n')
  const pages = readJson(join(dir, 'tree.json'), { groups: [] }).groups.reduce((n, g) => n + g.projects.reduce((m, p) => m + p.docs.length, 0), 0)
  const linked = readJson(join(dir, 'tree.json'), {}).team === url
  return `${WORKBENCH}  ${BUNDLE_KEY}: published at ${url}\n${plural(pages, 'page')}, ${plural(Object.keys(files).length, 'file')} recorded${linked ? '' : '\nThe root files do not have the link yet: run `bundle --json` again and publish the files that changed'}`
}

// ---- where an anchor is ----

/**
 * The repo, the file and the part of a comment anchor `<project>/<kind>/<page>#<part>`, for the
 * kb-comments skill: { project, name, repo, checkout, file, kind, title, part, build, check }.
 */
export function whereIs(anchor, { projects: list = DEFAULTS.projects } = {}) {
  const m = /^([a-z0-9][a-z0-9-]*)\/([^#\s]+?)(?:#([^\s]+))?$/i.exec(String(anchor ?? '').trim())
  if (!m) throw new Error(`"${anchor}" is not an anchor: it must be <project>/<kind>/<page>#<part>, such as skillsaw/prd/2026-12-04-kb-bundle#FR-4`)
  const [, slug, key, part = ''] = m
  if (slug === WORKBENCH)
    return { project: WORKBENCH, name: 'Ember Workbench', repo: HOME_REPO, checkout: SITE, file: 'ember-workbench/_tree/workbench-tree.mjs', kind: 'tree', title: 'The Workbench page', part, build: 'node ember-workbench/_tree/workbench-tree.mjs build --public', check: 'npm test --prefix ember-workbench/_tree' }
  const p = readProject(findProject(loadProjects(list), slug))
  if (p.problem) throw new Error(`${p.name}: ${p.problem}`)
  const config = sk.loadConfig(p.checkout)
  const [kind, ...rest] = key.split('/')
  let file
  let title
  if (key === TREE_KEY) {
    file = p.kb
    title = `${p.name} knowledge base`
  } else if (rest.join('/') === 'index' && config.docs[kind]) {
    file = join(p.checkout, config.docs[kind], 'index.html')
    title = `${p.name}: ${sk.KINDS[kind]?.title ?? kind}`
  } else {
    const n = walk(p.groups).find((x) => x.key === key)
    if (!n) throw new Error(`${p.name} has no page ${key}. Its pages: ${walk(p.groups).map((x) => x.key).join(', ')}`)
    file = n.file
    title = n.title
  }
  if (!file || !existsSync(file)) throw new Error(`${p.name}: no file for ${key}`)
  const rel = relative(p.checkout, file).split('\\').join('/')
  const [build, check] = (COMMANDS[kind] ?? []).map((c) => `npx skillsaw ${c} ${posix.dirname(rel)}`)
  return { project: p.slug, name: p.name, repo: p.repo, checkout: p.checkout, file: rel, kind, title, part, ...(build ? { build, check } : {}) }
}

export const shownPath = (path) => relative(resolve('.'), path) || '.'
