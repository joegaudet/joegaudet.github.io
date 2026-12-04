// Tests for workbench-tree.mjs. Run: npm test (in ember-workbench/_tree/, after npm install).
// The last test makes real projects with the skillsaw CLI of this folder.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { parse } from '@skillsaw/cli'
import {
  build,
  check,
  childCounts,
  findProject,
  hrefFor,
  parseProjects,
  parseShow,
  publishRecord,
  show,
  stale,
  whatsNew,
  withFamily,
} from './workbench-tree.mjs'

test('parseProjects reads each repo and its checkout, and skips comments', () => {
  const text = '# the tools\njoegaudet/jig:~/dev/jig\n\njoegaudet/ember-joinery:/src/joinery   # trailing\n# joegaudet/x:~/x\n'
  assert.deepEqual(parseProjects(text, '/home/me'), [
    { repo: 'joegaudet/jig', slug: 'jig', checkout: '/home/me/dev/jig' },
    { repo: 'joegaudet/ember-joinery', slug: 'ember-joinery', checkout: '/src/joinery' },
  ])
  assert.throws(() => parseProjects('jig ~/dev/jig'), /must be <owner\/repo>:<checkout>/)
  assert.throws(() => parseProjects('joegaudet/jig:'), /must be <owner\/repo>:<checkout>/)
  assert.throws(() => parseProjects('joegaudet/workbench:~/w'), /is for the Workbench page/)
})

test('withFamily gives the name and docs link of family.json, in its order; others come last', () => {
  const family = { tools: [{ slug: 'ember-joinery', name: 'Joinery', url: 'https://j/' }, { slug: 'jig', name: 'Jig', url: 'https://jig/' }] }
  const got = withFamily(parseProjects('joegaudet/ember-new-thing:/a\njoegaudet/jig:/b\njoegaudet/ember-joinery:/c', '/h'), family)
  assert.deepEqual(got.map((p) => [p.slug, p.name, p.url]), [
    ['ember-joinery', 'Joinery', 'https://j/'],
    ['jig', 'Jig', 'https://jig/'],
    ['ember-new-thing', 'New Thing', ''],
  ])
})

test('parseShow reads the groups and the levels of `skillsaw tree show`', () => {
  const text = [
    'Billing export',
    '  one-pager/2026-11-02-export  draft  Billing export',
    '    prd/2026-11-05-export  draft  Billing export',
    '      adr/0001-csv  proposed  Use CSV  for the export',
    '    walkthrough/2026-11-09-run    Export a month',
    'Not placed',
    '  adr/0002-node  accepted  Pin the Node version',
  ].join('\n')
  const groups = parseShow(text)
  assert.deepEqual(groups.map((g) => g.title), ['Billing export', 'Not placed'])
  const [one] = groups[0].nodes
  assert.equal(one.key, 'one-pager/2026-11-02-export')
  assert.deepEqual(one.children.map((c) => c.key), ['prd/2026-11-05-export', 'walkthrough/2026-11-09-run'])
  assert.deepEqual(one.children[0].children[0], { key: 'adr/0001-csv', state: 'proposed', title: 'Use CSV  for the export', children: [] })
  assert.equal(one.children[1].state, '', 'a page with no status keeps its title')
  assert.equal(one.children[1].title, 'Export a month')
  assert.deepEqual(parseShow('no pages'), [])
  assert.throws(() => parseShow('G\n    prd/x  draft  Too deep'), /no parent/)
})

test('hrefFor gives the claude.ai link, else a URL under pagesUrl, else a relative path', () => {
  const at = { root: '/dev/jig', file: '/dev/jig/docs/prd/x/index.html', from: '/site/out/index.html' }
  assert.equal(hrefFor({ ...at, url: 'https://claude.ai/a/1', pagesUrl: 'https://p/' }), 'https://claude.ai/a/1')
  assert.equal(hrefFor({ ...at, pagesUrl: 'https://pages.example/jig/' }), 'https://pages.example/jig/docs/prd/x/index.html')
  assert.equal(hrefFor(at), '../../dev/jig/docs/prd/x/index.html')
})

test('whatsNew keeps 30 days up to the newest change, newest first, in the given order on a tie', () => {
  const rows = [
    { date: '2026-10-01', id: 'old' },
    { date: '2026-11-20', id: 'a' },
    { date: 'not a date', id: 'bad' },
    { date: '2026-11-20', id: 'b' },
    { date: '2026-12-01', id: 'new' },
  ]
  assert.deepEqual(whatsNew(rows).map((r) => r.id), ['new', 'a', 'b'])
  assert.deepEqual(whatsNew(rows, 30, 1).map((r) => r.id), ['new'])
  assert.deepEqual(whatsNew([]), [])
})

test('childCounts counts the children by kind, in the order of the kinds', () => {
  const node = { children: [{ kind: 'adr' }, { kind: 'walkthrough' }, { kind: 'adr' }, { kind: 'prd' }] }
  assert.equal(childCounts(node), '1 PRD · 2 ADRs · 1 walkthrough')
  assert.equal(childCounts({ children: [] }), '')
})

test('findProject accepts the slug, the repo, the name or the short name', () => {
  const projects = withFamily(parseProjects('joegaudet/ember-joinery:/a\njoegaudet/real-enums:/b', '/h'), {
    tools: [{ slug: 'ember-joinery', name: 'Joinery' }, { slug: 'real-enums', name: 'Real Enums' }],
  })
  assert.equal(findProject(projects, 'joinery').slug, 'ember-joinery')
  assert.equal(findProject(projects, 'Real Enums').slug, 'real-enums')
  assert.equal(findProject(projects, 'joegaudet/real-enums').slug, 'real-enums')
  assert.throws(() => findProject(projects, 'lattice'), /no project "lattice".*ember-joinery, real-enums, workbench/)
})

// ---- with real projects ----

const require = createRequire(import.meta.url)
const pkg = require.resolve('@skillsaw/cli/package.json')
const CLI = join(dirname(pkg), JSON.parse(readFileSync(pkg, 'utf8')).bin.skillsaw)
function run(cwd, cmd, args) {
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
  assert.equal(r.status, 0, `${cmd} ${args.join(' ')}: ${r.stderr}`)
}
const skillsaw = (cwd, ...args) => run(cwd, process.execPath, [CLI, ...args])

/** Two projects with pages (Harnessed, Millwork), one with none (Jig), one with no checkout (Meridian). */
function fixture() {
  const tmp = mkdtempSync(join(tmpdir(), 'workbench-tree-'))
  const harnessed = join(tmp, 'harnessed')
  const millwork = join(tmp, 'millwork')
  for (const dir of [harnessed, millwork, join(tmp, 'jig')]) {
    mkdirSync(dir)
    run(dir, 'git', ['init', '-q'])
  }
  skillsaw(harnessed, 'one-pager', 'new', 'export', '--title', 'Billing export', '--owner', 'Ana', '--date', '2026-11-02')
  skillsaw(harnessed, 'prd', 'new', 'export', '--title', 'Billing export', '--owner', 'Ana', '--date', '2026-11-05', '--one-pager', 'docs/one-pagers/2026-11-02-export')
  skillsaw(harnessed, 'adr', 'new', 'csv', '--title', 'Use CSV for the export', '--owner', 'Ana', '--prd', 'docs/prd/2026-11-05-export')
  skillsaw(harnessed, 'adr', 'new', 'node', '--title', 'Pin the Node version', '--owner', 'Ana')
  writeFileSync(
    join(harnessed, 'docs/tree.json'),
    JSON.stringify({
      title: 'Knowledge base',
      owner: 'skillsaw',
      groups: [{ id: 'export', title: 'Billing export', summary: 'The export of invoices.' }],
      place: { 'one-pager/2026-11-02-export': { group: 'export' } },
      published: {},
    }),
  )
  skillsaw(harnessed, 'tree', 'build')
  skillsaw(millwork, 'prd', 'new', 'codegen', '--title', 'Codegen from one contract', '--owner', 'Bo', '--date', '2026-11-20')
  const projects = join(tmp, 'projects.txt')
  writeFileSync(
    projects,
    ['harnessed', 'millwork', 'jig'].map((s) => `joegaudet/${s}:${join(tmp, s)}`).join('\n') + `\njoegaudet/meridian:${join(tmp, 'missing')}\n`,
  )
  return { tmp, harnessed, projects, out: join(tmp, 'out/index.html') }
}

const kindsUp = (node) => {
  const out = []
  for (let n = node; n; n = n.parent) {
    if (n.tag === 'details') out.push(n.attrs['data-kind'])
    if (n.tag === 'section') out.push(n.attrs.id)
  }
  return out
}

test('build, show, stale, publish-record and check on real skillsaw projects', () => {
  const fx = fixture()
  const opts = { projects: fx.projects, out: fx.out }

  // build: the Workbench, then each project in the order of family.json, then its groups and pages
  const built = build(opts)
  assert.equal(built.pages, 5)
  const text = readFileSync(fx.out, 'utf8')
  const doc = parse(text)
  const ids = doc.findAll('section').map((s) => s.attrs.id).filter((id) => id?.startsWith('project-') && !id.includes('-group-'))
  assert.deepEqual(ids, ['project-millwork', 'project-meridian', 'project-harnessed', 'project-jig'])
  const csv = doc.findAll('details').find((d) => d.findAll('summary')[0].text().includes('Use CSV'))
  assert.deepEqual(kindsUp(csv), ['adr', 'prd', 'one-pager', 'project-harnessed-group-export', 'project-harnessed', 'tree'])
  const node = doc.findAll('details').find((d) => d.findAll('summary')[0].text().includes('Pin the Node'))
  assert.equal(kindsUp(node)[1], 'project-harnessed-group-not-placed')
  assert.match(text, /The export of invoices\./)
  assert.match(text, /<p class="kb-gsum">No skillsaw pages yet\.<\/p>/)
  assert.match(text, /<p class="kb-gsum">Not read: no checkout at [^<]*missing\.<\/p>/)
  assert.match(text, /<td>Millwork<\/td><td><a href="[^"]*">Codegen from one contract<\/a><\/td><td>Bo<\/td>/)

  // each relative link opens a file that is there
  const hrefs = doc.findAll('a').map((a) => a.attrs.href).filter((h) => h && !/^(https?:|#)/.test(h))
  assert.ok(hrefs.length >= 8)
  for (const h of hrefs) assert.ok(existsSync(join(dirname(fx.out), h.split('#')[0])), `no file for ${h}`)

  // the same projects give the same page, and the file is not written again
  const mtime = statSync(fx.out).mtimeMs
  build(opts)
  assert.equal(readFileSync(fx.out, 'utf8'), text)
  assert.equal(statSync(fx.out).mtimeMs, mtime)

  // show
  const lines = show({ projects: fx.projects })
  assert.equal(lines[0], 'Ember Workbench')
  assert.ok(lines.includes('  Jig  no pages'))
  const at = lines.findIndex((l) => l.includes('one-pager/2026-11-02-export'))
  assert.match(lines[at - 1], /^ {4}Billing export$/)
  assert.match(lines[at + 1], /^ {8}prd\/2026-11-05-export {2}draft {2}Billing export$/)
  assert.match(lines[at + 2], /^ {10}adr\/0001-csv {2}proposed {2}Use CSV for the export$/)

  // stale: the pages of each project in publish order, then the Workbench page
  let rows = stale(opts)
  assert.deepEqual(rows.find((r) => r[0] === 'harnessed'), ['harnessed', 'one-pager/2026-11-02-export', join(fx.harnessed, 'docs/one-pagers/2026-11-02-export/index.html')])
  assert.deepEqual(rows.at(-1), ['workbench', 'tree', fx.out])

  // publish-record of a project page: the project records it, and the Workbench page links it
  publishRecord({ ...opts, project: 'harnessed', key: 'prd/2026-11-05-export', url: 'https://claude.ai/public/artifacts/prd-1' })
  const tree = JSON.parse(readFileSync(join(fx.harnessed, 'docs/tree.json'), 'utf8'))
  assert.equal(tree.published['prd/2026-11-05-export'].url, 'https://claude.ai/public/artifacts/prd-1')
  assert.match(readFileSync(fx.out, 'utf8'), /<a href="https:\/\/claude\.ai\/public\/artifacts\/prd-1">Billing export<\/a> <span class="tag">Draft/)

  // publish-record of the Workbench page: it is not stale until it changes
  publishRecord({ ...opts, project: 'workbench', key: 'tree', url: 'https://claude.ai/public/artifacts/kb' })
  rows = stale(opts)
  assert.ok(!rows.some((r) => r[0] === 'workbench'))
  assert.ok(!rows.some((r) => r[1] === 'prd/2026-11-05-export'))
  assert.throws(() => publishRecord({ ...opts, project: 'workbench', url: 'https://example.com/kb' }), /must be an https:\/\/claude\.ai\/ URL/)

  // check: the projects pass, and a missing checkout fails
  const checked = check({ projects: fx.projects })
  assert.equal(checked.ok, false)
  assert.ok(checked.lines.some((l) => /^harnessed {2}docs\/tree\.json: ok$/.test(l)), checked.lines.join('\n'))
  assert.ok(checked.lines.some((l) => l.startsWith('meridian  no checkout')))

  // the build never writes over a file that is not a Workbench page
  const other = join(fx.tmp, 'other.html')
  writeFileSync(other, '<p>mine</p>')
  assert.throws(() => build({ projects: fx.projects, out: other }), /is not a Workbench page/)
  assert.equal(readFileSync(other, 'utf8'), '<p>mine</p>')
})

test('build --public needs a URL for each page, and writes no local path', () => {
  const fx = fixture()
  const out = join(fx.tmp, 'site/knowledge-base/index.html')
  const opts = { projects: fx.projects, out, public: true }

  // a project that cannot be read stops a public build
  assert.throws(() => build(opts), /not read: Meridian: no checkout/)
  writeFileSync(fx.projects, readFileSync(fx.projects, 'utf8').replace(/^joegaudet\/meridian:.*$/m, ''))

  // a page with no claude.ai link and no pagesUrl has no URL
  assert.throws(() => build(opts), /no URL for: Millwork prd\/2026-11-20-codegen, Millwork tree, Harnessed one-pager\/2026-11-02-export, .*Harnessed tree\. Set tracker\.pagesUrl/)
  for (const [dir, url] of [[fx.harnessed, 'https://example.com/harnessed'], [join(fx.tmp, 'millwork'), 'https://example.com/millwork/']]) {
    const file = join(dir, '.skillsaw/config.json')
    const config = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify({ ...config, tracker: { pagesUrl: url } }))
  }
  skillsaw(fx.harnessed, 'tree', 'build')

  build(opts)
  const text = readFileSync(out, 'utf8')
  assert.match(text, /<link rel="canonical" href="https:\/\/ember-workbench\.dev\/knowledge-base\/">/)
  assert.match(text, /<nav class="sk-crumbs" aria-label="Breadcrumb"><ol><li><a href="\.\.\/">Ember Workbench<\/a><\/li><li><span aria-current="page">Knowledge base<\/span><\/li><\/ol><\/nav>/)
  assert.ok(!text.includes(fx.tmp), 'the page names a local path')
  const doc = parse(text)
  const hrefs = doc.findAll('a').map((a) => a.attrs.href)
  for (const h of hrefs) assert.match(h, /^(https:\/\/|#|\.\.\/$)/)
  assert.ok(hrefs.includes('https://example.com/millwork/docs/prd/2026-11-20-codegen/index.html'))
  assert.ok(hrefs.includes('https://example.com/harnessed/docs/index.html'))

  // a build that is not public has no canonical link and no crumbs
  build({ projects: fx.projects, out: fx.out })
  assert.doesNotMatch(readFileSync(fx.out, 'utf8'), /rel="canonical"|<nav class="sk-crumbs"/)
})
