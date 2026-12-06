#!/usr/bin/env node
// Converts the Markdown ADRs and plans of a Workbench project into skillsaw pages: one ADR page
// for each `NNNN-*.md` ADR, and one PRD page for each plan. The text of the Markdown file goes
// into the matching section of the page with no change. A section that the Markdown file does
// not have says "Not recorded in the original ADR." (or plan). Then `adr check` and `prd check`
// can fail on the parts that the original did not record (drivers, options, requirement cards).
//
// The plan of a project is a JSON file (see convert/millwork.json). The command:
//   node convert-md.mjs <repo root> <plan.json> [--cli <skillsaw cli.js>] [--today YYYY-MM-DD]
// writes the pages, builds them with the skillsaw CLI, writes tree.json, deletes the Markdown
// files and changes each reference to them in the other files of the repo.

import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Lexer, Parser, Renderer, TextRenderer } from 'marked'
import { skillsawCli } from './skillsaw.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const GAP = { adr: 'Not recorded in the original ADR.', prd: 'Not recorded in the original plan.' }
const ADR_STATUSES = ['accepted', 'proposed', 'rejected', 'deprecated', 'superseded']
const PRD_STATUSES = ['draft', 'in-review', 'approved', 'building', 'shipped', 'superseded']
const DATE = /\b(\d{4}-\d{2}-\d{2})\b/

export const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const label = s => s.replace(/(^|-)([a-z])/g, (_, d, c) => `${d ? ' ' : ''}${c.toUpperCase()}`)

// ---- Markdown structure ----

/** The plain text of inline tokens. */
export function plain(tokens) {
  return new Parser({ renderer: new TextRenderer() }).parseInline(tokens ?? [])
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
}

/**
 * The parts of a Markdown file: the text of its `#` heading, the tokens before the first `##`
 * heading, and each `##` section with its tokens (the deeper headings stay in the section).
 */
export function splitDoc(md) {
  const tokens = new Lexer({ gfm: true }).lex(md)
  let title
  const preamble = []
  const sections = []
  for (const t of tokens) {
    if (t.type === 'heading' && t.depth === 1 && title === undefined && !sections.length) {
      title = t
      continue
    }
    if (t.type === 'heading' && t.depth <= 2) {
      sections.push({ heading: t, text: plain(t.tokens), tokens: [] })
      continue
    }
    ;(sections.at(-1)?.tokens ?? preamble).push(t)
  }
  for (const list of [preamble, ...sections.map(s => s.tokens)]) list.links = tokens.links
  return { title, preamble, sections }
}

/** The GitHub anchor of a heading text: lower case, no punctuation, a hyphen for each space. */
export function githubSlug(text) {
  return text.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-')
}

/** Gives each slug a unique id, as GitHub does: `a`, `a-1`, `a-2`. */
class Slugger {
  constructor() { this.seen = new Map() }
  slug(text) {
    const base = githubSlug(text)
    const n = this.seen.get(base) ?? 0
    this.seen.set(base, n + 1)
    return n ? `${base}-${n}` : base
  }
}

// ---- ADR status and dates ----

/**
 * Takes the status and the date out of an ADR: a `## Status` section, or a `Status:` or `Date:`
 * line (or list item) before the first section. Returns them, and the doc without them.
 */
export function takeAdrMeta(doc) {
  let status = ''
  let date = ''
  const keep = []
  for (const t of doc.preamble) {
    if (t.type === 'list') {
      const rest = t.items.filter(item => {
        const m = /^(status|date)\s*:\s*([\s\S]*)$/i.exec(item.text.trim())
        if (!m) return true
        if (m[1].toLowerCase() === 'status') status = m[2].replace(/\s+/g, ' ').trim()
        else date = DATE.exec(m[2])?.[1] ?? date
        return false
      })
      if (rest.length) keep.push({ ...t, items: rest, raw: rest.map(i => i.raw).join('') })
      continue
    }
    if (t.type === 'paragraph') {
      const lines = t.text.split('\n')
      const rest = []
      let inStatus = false
      for (const line of lines) {
        const m = /^(status|date)\s*:\s*(.*)$/i.exec(line.trim())
        if (m && m[1].toLowerCase() === 'status') { status = m[2].trim(); inStatus = true; continue }
        if (m) { date = DATE.exec(m[2])?.[1] ?? date; inStatus = false; continue }
        if (inStatus && line.trim()) { status += ` ${line.trim()}`; continue }
        rest.push(line)
      }
      if (rest.join('').trim()) keep.push(...new Lexer({ gfm: true }).lex(rest.join('\n')))
      continue
    }
    keep.push(t)
  }
  keep.links = doc.preamble.links
  const sections = doc.sections.filter(s => {
    if (!/^status$/i.test(s.text.trim())) return true
    status = s.tokens.filter(t => t.raw.trim()).map(t => t.raw.trim()).join(' ').replace(/\s+/g, ' ')
    return false
  })
  return { status, date: date || DATE.exec(status)?.[1] || '', doc: { ...doc, preamble: keep, sections } }
}

/** The state of a status text ("Accepted (M0)." gives `accepted`), or '' when it names none. */
export function statusState(text, states = ADR_STATUSES) {
  const m = new RegExp(`\\b(${states.join('|')})\\b`, 'i').exec(text)
  return m ? m[1].toLowerCase() : ''
}

// ---- where each section goes ----

const ADR_RULES = [
  ['context', /^(context|background|problem)/i],
  ['drivers', /^(decision )?drivers/i],
  ['options', /^(options|alternatives|considered options)/i],
  ['decision', /^decision|^amendment|changes \(\d{4}-|^v\d+ changes/i],
  ['consequences', /^(consequences|limits|remaining work|trade-?offs)/i],
  ['confirmation', /^(evidence|confirmation|verification|real-browser checks)/i],
]

const PRD_RULES = [
  ['summary', /^name\b/i],
  ['glossary', /^(terms|glossary)\b/i],
  ['risks', /risk/i],
  ['open-questions', /open questions?/i],
  ['alternatives', /decision/i],
  ['future-work', /not in v1|^follow-up|\(later\)/i],
  ['goals', /\bgoals?\b|non-goals|^the idea|scope/i],
  ['landscape', /what already exists|examples that this plan follows|what to copy from/i],
  ['rollout', /deploy|release|installation|^ci shape/i],
  ['work-items', /phase|milestone|^steps\b|^tasks\b|pr sequence|autonomous execution|next steps/i],
  ['requirements', /definition of done|gate|parity matrix|feature list|^inventory|^tests\b|^vectors/i],
  ['observability', /^verification|upstream watch/i],
  ['data-api', /component api|^commands\b|wire protocol/i],
  ['ui', /guide|site\b|marketing|demo|homepage|page sections|live examples|website|^theme|^keyboard|^dom$/i],
]

/** The plain heading text without its number ("4. Architecture" gives "Architecture"). */
const bare = text => text.replace(/^\d+(\.\d+)*\.?\s+/, '').trim()

/**
 * The section of each `##` part. A part with no rule goes after the part before it (an ADR) or
 * into the proposed design (a plan). `map` gives the section of a heading by its text.
 */
export function placeSections(kind, sections, map = {}) {
  const rules = kind === 'adr' ? ADR_RULES : PRD_RULES
  let last = kind === 'adr' ? 'context' : 'proposed'
  return sections.map(s => {
    const name = bare(s.text)
    const id = map[s.text] ?? map[name] ?? rules.find(([, re]) => re.test(name))?.[0] ?? (kind === 'adr' ? last : 'proposed')
    last = id
    return { ...s, id }
  })
}

// ---- links ----

/**
 * The href of a link of a converted page. A link to a converted Markdown file goes to its new
 * page, a link to another file of the repo goes to GitHub, and a URL stays as it is.
 * `ctx`: { root, from (the Markdown path), out (the page path), pages: Map(md path → { out, anchors }),
 * repo, branch, warn(text) }.
 */
export function rewriteHref(href, ctx, image = false) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href
  const [rawPath, hash = ''] = href.split('#')
  const self = ctx.pages.get(ctx.from)
  if (!rawPath) {
    const id = self?.anchors.get(hash)
    if (!id && hash) ctx.warn(`${ctx.from}: no heading for the anchor #${hash}`)
    return id ? `#${id}` : `#${hash}`
  }
  let path
  try { path = decodeURI(rawPath) } catch { path = rawPath }
  const target = path.startsWith('/') ? posix.normalize(path.slice(1)) : posix.join(posix.dirname(ctx.from), path)
  if (target.startsWith('..')) {
    ctx.warn(`${ctx.from}: the link ${href} is outside the repo`)
    return href
  }
  const page = ctx.pages.get(target)
  if (page && !image) {
    const rel = posix.relative(posix.dirname(ctx.out), page.out)
    if (!hash) return rel
    const id = page.anchors.get(hash)
    if (!id) ctx.warn(`${ctx.from}: ${target} has no heading for the anchor #${hash}`)
    return id ? `${rel}#${id}` : rel
  }
  const file = join(ctx.root, target)
  if (!existsSync(file)) ctx.warn(`${ctx.from}: the link ${href} names no file (${target})`)
  const dir = existsSync(file) && statSync(file).isDirectory()
  const way = image ? 'raw' : dir ? 'tree' : 'blob'
  const url = `https://github.com/${ctx.repo}/${way}/${ctx.branch}/${target.split('/').map(encodeURIComponent).join('/')}`
  return hash && !image ? `${url}#${hash}` : url
}

/** Links "ADR 0002" and "ADR-0002" in text (not in a link or in code) to the page of that ADR. */
export function linkAdrMentions(html, hrefOf) {
  let depth = 0
  return html
    .split(/(<[^>]+>)/)
    .map(part => {
      if (part.startsWith('<')) {
        if (/^<(a|code|pre)\b/i.test(part)) depth++
        else if (/^<\/(a|code|pre)>/i.test(part)) depth--
        return part
      }
      if (depth) return part
      return part.replace(/\bADR[ -](\d{4})\b/g, (all, n) => {
        const href = hrefOf(n)
        return href ? `<a href="${esc(href)}">${all}</a>` : all
      })
    })
    .join('')
}

// ---- HTML of the Markdown parts ----

function renderer(ctx) {
  const r = new Renderer()
  r.heading = function ({ tokens, depth }) {
    const text = plain(tokens)
    const level = Math.min(6, depth + ctx.shift)
    const id = `md-${ctx.slugger.slug(text)}`
    return `<h${level} id="${id}">${this.parser.parseInline(tokens)}</h${level}>\n`
  }
  r.link = function ({ href, title, tokens }) {
    const t = title ? ` title="${esc(title)}"` : ''
    ctx.inLink = true
    const text = this.parser.parseInline(tokens)
    ctx.inLink = false
    return `<a href="${esc(rewriteHref(href, ctx))}"${t}>${text}</a>`
  }
  // A code span that names a converted Markdown file links to its page. The text stays.
  r.codespan = function ({ text }) {
    const code = `<code>${esc(text)}</code>`
    if (ctx.inLink) return code
    const m = /^([\w./@-]+\.md)(#[\w-]+)?$/.exec(text)
    if (!m) return code
    const page = [posix.join(posix.dirname(ctx.from), m[1]), posix.normalize(m[1])].find(t => ctx.pages.has(t))
    if (!page) return code
    return `<a href="${esc(rewriteHref(posix.relative(posix.dirname(ctx.from), page) + (m[2] ?? ''), ctx))}">${code}</a>`
  }
  r.image = function ({ href, title, text }) {
    const t = title ? ` title="${esc(title)}"` : ''
    return `<img src="${esc(rewriteHref(href, ctx, true))}" alt="${esc(text)}"${t}>`
  }
  r.table = function (token) {
    return `<div class="table-wrap">${Renderer.prototype.table.call(this, token)}</div>\n`
  }
  return r
}

/** The HTML of a list of block tokens. `shift` makes `###` an `h4` in a section, for example. */
export function renderTokens(tokens, ctx, shift = 1) {
  if (!tokens.length) return ''
  const list = [...tokens]
  list.links = tokens.links ?? {}
  return new Parser({ gfm: true, renderer: renderer({ ...ctx, shift }) }).parse(list)
}

/** The ids that the headings of a doc get, by their GitHub anchor (for links from other files). */
export function anchorsOf(doc, placed, sectionTitles) {
  const anchors = new Map()
  const github = new Slugger()
  const ours = new Slugger()
  const used = new Set()
  const walk = tokens => {
    for (const t of tokens) {
      if (t.type !== 'heading') continue
      const text = plain(t.tokens)
      anchors.set(github.slug(text), `md-${ours.slug(text)}`)
    }
  }
  walk(doc.preamble)
  for (const s of placed) {
    const own = !used.has(s.id) && sectionTitles[s.id]?.toLowerCase() === bare(s.text).toLowerCase()
    used.add(s.id)
    if (own) anchors.set(github.slug(s.text), s.id)
    else anchors.set(github.slug(s.text), `md-${ours.slug(s.text)}`)
    walk(s.tokens)
  }
  return anchors
}

/**
 * The HTML of each section: the parts in their order. The first part of a section with the
 * title of the section has no heading of its own; each other part gets an `h3` with its text.
 * Each heading gets the same id as in `anchorsOf`.
 */
export function sectionHtml(doc, placed, sectionTitles, ctx, top) {
  const slugger = new Slugger()
  const c = { ...ctx, slugger }
  const out = new Map()
  const add = (id, html) => out.set(id, (out.get(id) ?? '') + html)
  if (doc.preamble.length) add(top, renderTokens(doc.preamble, c, 1))
  const used = new Set()
  for (const s of placed) {
    const own = !used.has(s.id) && sectionTitles[s.id]?.toLowerCase() === bare(s.text).toLowerCase()
    used.add(s.id)
    let head = ''
    if (!own) {
      const id = `md-${slugger.slug(s.text)}`
      head = `<h3 id="${id}">${new Parser({ renderer: renderer(c) }).parseInline(s.heading.tokens)}</h3>\n`
    }
    add(s.id, head + renderTokens(s.tokens, c, 1))
  }
  return out
}

/** The first sentence of the first paragraph or list item, as inline HTML, or ''. */
export function firstSentence(tokens, ctx) {
  let label = false
  for (const t of tokens) {
    if (t.type === 'space') continue
    // A label paragraph ("**Changes**") and the list under it are not the lead.
    const underLabel = label && t.type === 'list'
    label = t.type === 'paragraph' && /^(\*\*|__)[^*_]+\1:?$/.test(t.text.trim())
    if (label || underLabel) continue
    const text = t.type === 'paragraph' ? t.text : t.type === 'list' ? t.items[0]?.text : undefined
    // A line of dates and statuses ("Date: 2026-12-01. Status: draft.") is not the lead.
    if (!text || /^(date|status|updated|created)\s*:/i.test(text.trim())) continue
    const one = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z`*_[])/)[0]
    const html = new Parser({ renderer: renderer({ ...ctx, slugger: new Slugger(), shift: 1 }) }).parseInline(
      Lexer.lexInline(one, { gfm: true }),
    )
    return html
  }
  return ''
}

// ---- the pages ----

const sectionTitles = template => {
  const titles = {}
  for (const m of template.matchAll(/<section id="([\w-]+)">\s*<h2[^>]*>([^<]*)<\/h2>/g)) titles[m[1]] = m[2]
  return titles
}

/** The template with the body of each section in `bodies` (the `h2` stays). */
function fillSections(template, bodies, gap) {
  return template.replace(
    /(<section id="([\w-]+)">\s*<h2[^>]*>[^<]*<\/h2>)[\s\S]*?(\n<\/section>)/g,
    (all, head, id, end) => {
      if (id === 'interview' || id === 'changelog') return all
      const body = bodies.get(id)?.trim()
      return `${head}\n${body || `<p>${esc(gap)}</p>`}${end}`
    },
  )
}

const changelogRows = rows =>
  [...rows]
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.date.localeCompare(b.r.date) || a.i - b.i)
    .map(({ r }) => `<tr><td class="num">${esc(r.date)}</td><td>${esc(r.author)}</td><td>${r.html ?? esc(r.change)}</td></tr>`)
    .join('\n')

function fillRecord(text, { interview, changes }) {
  return text
    .replace(/(<table class="interview">[\s\S]*?<tbody>)[\s\S]*?(<\/tbody>)/, (_, a, b) => `${a}\n${interview}\n    ${b}`)
    .replace(/(<section id="changelog">[\s\S]*?<tbody>)[\s\S]*?(<\/tbody>)/, (_, a, b) => `${a}${changelogRows(changes)}${b}`)
}

const sourceRow = (from, commit) =>
  `<tr><td>Where does the text of this page come from?</td><td>From the Markdown file <code>${esc(from)}</code> at commit <code>${esc(commit)}</code>. The text of each section is the text of the Markdown file. A section that the Markdown file does not have says so.</td><td>Document: ${esc(from)}</td></tr>`

/**
 * The HTML of an ADR page. `p`: { template, number, doc (from takeAdrMeta), status, date, owner,
 * created, updated, prd (an a element or 'None'), related (HTML or 'None'), replacedBy (HTML),
 * changes, from, commit, ctx }.
 */
export function adrPage(p) {
  const titles = sectionTitles(p.template)
  const placed = placeSections('adr', p.doc.sections, p.map)
  const bodies = sectionHtml(p.doc, placed, titles, p.ctx, 'context')
  const decision = placed.find(s => s.id === 'decision')
  const lead = (decision && firstSentence(decision.tokens, p.ctx)) || esc(GAP.adr)
  const state = p.state
  const title = new Parser({ renderer: renderer({ ...p.ctx, slugger: new Slugger(), shift: 0 }) }).parseInline(p.titleTokens)
  let text = p.template
    .replaceAll('{{NUMBER}}', p.number)
    .replace(/<title>[^<]*<\/title>/, `<title>ADR-${p.number} ${esc(p.titleText)}</title>`)
    .replace(/<h1>[^<]*<\/h1>/, `<h1>${title}</h1>`)
    .replace(/<p class="lead">[\s\S]*?<\/p>/, `<p class="lead">${lead}</p>`)
    .replace(
      /<dd data-meta="status"[^>]*>[\s\S]*?<\/dd>/,
      `<dd data-meta="status" data-status="${state}"><span class="tag">${label(state)}</span>${p.replacedBy ? ` by ${p.replacedBy}` : ''}</dd>`,
    )
    .replace('{{OWNER}}', esc(p.owner))
    .replace(/(<dd data-meta="created"><time>)\{\{DATE\}\}/, `$1${p.created}`)
    .replace(/(<dd data-meta="updated"><time>)\{\{DATE\}\}/, `$1${p.updated}`)
    .replace('{{PRD}}', p.prd)
    .replace(/(<dd data-meta="related">)None(<\/dd>)/, `$1${p.related}$2`)
  text = fillSections(text, bodies, GAP.adr)
  return fillRecord(text, { interview: sourceRow(p.from, p.commit), changes: p.changes })
}

/** The HTML of a PRD page. Like `adrPage`, with `state` in PRD_STATUSES and the regimes left out. */
export function prdPage(p) {
  const template = p.template.replace(/<section id="compliance">[\s\S]*?<\/section>\n\n/, '')
  const titles = sectionTitles(template)
  const placed = placeSections('prd', p.doc.sections, p.map)
  const bodies = sectionHtml(p.doc, placed, titles, p.ctx, 'summary')
  // `p.lead`: a sentence of the plan (the spec can name one when the first sentence is not a summary).
  const named = p.lead && new Parser({ renderer: renderer({ ...p.ctx, slugger: new Slugger(), shift: 1 }) }).parseInline(Lexer.lexInline(p.lead, { gfm: true }))
  const lead = named || firstSentence(p.doc.preamble, p.ctx) || esc(GAP.prd)
  const title = new Parser({ renderer: renderer({ ...p.ctx, slugger: new Slugger(), shift: 0 }) }).parseInline(p.titleTokens)
  let text = template
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(p.titleText)}</title>`)
    .replace(/<h1>[^<]*<\/h1>/, `<h1>${title}</h1>`)
    .replace(/<p class="lead">[\s\S]*?<\/p>/, `<p class="lead">${lead}</p>`)
    .replace(
      /<dd data-meta="status"[^>]*>[\s\S]*?<\/dd>/,
      `<dd data-meta="status" data-status="${p.state}"><span class="tag">${label(p.state)}</span></dd>`,
    )
    .replace('{{OWNER}}', esc(p.owner))
    .replace(/(<dd data-meta="created"><time>)\{\{DATE\}\}/, `$1${p.created}`)
    .replace(/(<dd data-meta="updated"><time>)\{\{DATE\}\}/, `$1${p.updated}`)
    .replace('{{ONE_PAGER}}', 'None')
    .replace(/(<dd data-meta="related">)None(<\/dd>)/, `$1${p.related}$2`)
  if (/open items|open questions/i.test(placed.filter(s => s.id === 'risks').map(s => s.text).join(' ')) &&
      !placed.some(s => s.id === 'open-questions'))
    bodies.set('open-questions', '<p>The original plan lists its open items under Risks.</p>')
  text = fillSections(text, bodies, GAP.prd)
  return fillRecord(text, { interview: sourceRow(p.from, p.commit), changes: p.changes })
}

// ---- the repo ----

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()

/** The commits that changed a file, oldest first: { date, author, subject, sha }. */
export function history(root, file) {
  const out = git(root, 'log', '--follow', '--format=%ad%x09%an%x09%h%x09%s', '--date=short', '--', file)
  return out
    ? out.split('\n').map(l => { const [date, author, sha, subject] = l.split('\t'); return { date, author, sha, subject } }).reverse()
    : []
}

function readTemplate(cli, kind) {
  const assets = join(dirname(dirname(cli)), 'assets')
  return readFileSync(join(assets, kind, kind === 'prd' ? 'template-greenfield.html' : 'template.html'), 'utf8')
}

const run = (cli, root, ...args) => execFileSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' })

/** The skillsaw CLI: `SKILLSAW_CLI`, else the CLI of the skillsaw checkout (skillsaw.mjs). */
export function defaultCli() {
  if (process.env.SKILLSAW_CLI) return resolve(process.env.SKILLSAW_CLI)
  return skillsawCli()
}

/**
 * Converts the files that `plan` names. Returns { pages: [{ kind, from, out }], warnings }.
 * It writes the pages and builds them; it does not delete the Markdown files (see `finish`).
 */
export function convert(root, plan, { cli = defaultCli(), today } = {}) {
  root = resolve(root)
  const warnings = []
  const owner = plan.owner
  const agent = `${owner} (agent)`
  const commit = git(root, 'rev-parse', '--short', 'HEAD')
  const branch = plan.branch ?? 'main'
  const adrDir = plan.adr?.dir ?? 'docs/adr'
  const prdDir = 'docs/prd'

  // The docs, their pages and their anchors.
  const items = []
  for (const p of plan.prd ?? []) {
    const md = readFileSync(join(root, p.from), 'utf8')
    const doc = splitDoc(md)
    const flat = s => s.replace(/\s+/g, ' ')
    if (p.lead && !flat(md).includes(flat(p.lead))) throw new Error(`${p.from}: the lead is not text of the file: ${p.lead}`)
    const log = history(root, p.from)
    const said = doc.preamble.map(t => /^date\s*:\s*(\d{4}-\d{2}-\d{2})/im.exec(t.raw)?.[1]).find(Boolean)
    const created = p.created ?? said ?? log[0]?.date ?? today
    items.push({ kind: 'prd', spec: p, doc, log, created, out: `${prdDir}/${created}-${p.slug}/index.html` })
  }
  if (plan.adr) {
    const names = readdirSync(join(root, plan.adr.from)).filter(n => /^\d{4}-.+\.md$/.test(n)).sort()
    for (const name of names) {
      const from = posix.join(plan.adr.from, name)
      const meta = takeAdrMeta(splitDoc(readFileSync(join(root, from), 'utf8')))
      const number = name.slice(0, 4)
      const slug = name.slice(5, -3)
      items.push({
        kind: 'adr', spec: { from, prd: plan.adr.prd, map: plan.adr.map }, doc: meta.doc, meta, number,
        log: history(root, from), out: `${adrDir}/${number}-${slug}/index.html`,
      })
    }
  }
  const templates = { adr: readTemplate(cli, 'adr'), prd: readTemplate(cli, 'prd') }
  const titles = { adr: sectionTitles(templates.adr), prd: sectionTitles(templates.prd) }
  const pages = new Map()
  for (const it of items) {
    const placed = placeSections(it.kind, it.doc.sections, it.spec.map)
    pages.set(it.spec.from, { out: it.out, anchors: anchorsOf(it.doc, placed, titles[it.kind]) })
  }
  const adrHref = (from, n) => {
    const a = items.find(x => x.kind === 'adr' && x.number === n)
    return a && posix.relative(posix.dirname(from), a.out)
  }
  const prdOf = from => items.find(x => x.kind === 'prd' && x.spec.from === from)

  for (const it of items) {
    const ctx = {
      root, from: it.spec.from, out: it.out, pages, repo: plan.repo, branch,
      warn: w => warnings.push(w),
    }
    const titleTokens = it.doc.title?.tokens ?? Lexer.lexInline(it.spec.title ?? it.spec.from)
    const changes = it.log.map(c => ({ date: c.date, author: c.author, change: `Commit ${c.sha}: ${c.subject}` }))
    const updated = [it.log.at(-1)?.date ?? '', it.created ?? '', it.meta?.date ?? ''].sort().at(-1) || today
    let html
    if (it.kind === 'adr') {
      const titleText = plain(titleTokens).replace(/^(ADR[ -]?)?\d{4}\s*[:.]\s*/i, '')
      const tt = Lexer.lexInline(it.doc.title.text.replace(/^(ADR[ -]?)?\d{4}\s*[:.]\s*/i, ''))
      const status = it.meta.status
      const state = statusState(status) || 'accepted'
      const created = it.meta.date || it.log[0]?.date || today
      const statusHtml = status
        ? new Parser({ renderer: renderer({ ...ctx, slugger: new Slugger(), shift: 0 }) }).parseInline(Lexer.lexInline(status, { gfm: true }))
        : ''
      changes.unshift({
        date: created, author: owner,
        html: status ? `Status in the Markdown file: ${linkAdrMentions(statusHtml, n => adrHref(it.out, n))}` : esc('The Markdown file has no status line. This page says Accepted.'),
      })
      for (const s of it.doc.sections) {
        const d = /^amendment/i.test(s.text) || /changes \(/i.test(s.text) ? DATE.exec(s.text)?.[1] : undefined
        if (d) changes.push({ date: d, author: owner, change: s.text })
      }
      changes.push({ date: today, author: agent, change: `Converted from ${it.spec.from} to this page. The text is the text of the Markdown file.` })
      const mentioned = [...new Set([...status.matchAll(/\bADRs? (\d{4})\b/g)].map(m => m[1]))].filter(n => n !== it.number)
      const links = mentioned.map(n => adrHref(it.out, n) && `<a href="${adrHref(it.out, n)}">ADR-${n}</a>`).filter(Boolean)
      const replacedBy = state === 'superseded' ? links[0] : undefined
      const prd = it.spec.prd && prdOf(it.spec.prd)
      it.html = adrPage({
        template: templates.adr, number: it.number, titleText, titleTokens: tt, doc: it.doc, state, owner,
        created, updated: updated < created ? created : updated,
        prd: prd ? `<a href="${posix.relative(posix.dirname(it.out), prd.out)}">PRD</a>` : 'None',
        related: (replacedBy ? links.slice(1) : links).join(', ') || 'None', replacedBy, changes, from: it.spec.from, commit, ctx,
        map: it.spec.map,
      })
    } else {
      const state = it.spec.status
      if (!PRD_STATUSES.includes(state)) throw new Error(`${it.spec.from}: status must be one of ${PRD_STATUSES.join(', ')}`)
      changes.push({ date: today, author: agent, change: `Converted from ${it.spec.from} to this page. The text is the text of the Markdown file.` })
      if (it.spec.statusWhy) changes.push({ date: today, author: agent, change: it.spec.statusWhy })
      const adrs = items.filter(x => x.kind === 'adr' && x.spec.prd === it.spec.from)
      const related = adrs.map(a => `<a href="${posix.relative(posix.dirname(it.out), a.out)}">ADR-${a.number}</a>`).join(', ') || 'None'
      it.html = prdPage({
        template: templates.prd, titleText: plain(titleTokens), titleTokens, doc: it.doc, state: state, owner,
        created: it.created, updated: updated < it.created ? it.created : updated, related, changes,
        from: it.spec.from, commit, ctx, map: it.spec.map, lead: it.spec.lead,
      })
    }
    // Link "ADR 0002" in the text of the sections (not in the header, which names the ADR itself).
    const start = it.html.indexOf('</header>')
    const end = it.html.indexOf('<p class="foot">')
    it.html =
      it.html.slice(0, start) +
      linkAdrMentions(it.html.slice(start, end), n => (n === it.number ? undefined : adrHref(it.out, n))) +
      it.html.slice(end)
    mkdirSync(join(root, dirname(it.out)), { recursive: true })
    writeFileSync(join(root, it.out), it.html)
  }

  // Config, then the build of each page, the indexes and the tree.
  writeConfig(root, plan)
  for (const it of items) run(cli, root, it.kind, 'build', it.out)
  run(cli, root, 'index', 'all')
  run(cli, root, 'tree', 'build')
  writeTree(root, plan, items)
  run(cli, root, 'tree', 'build')
  return { pages: items.map(it => ({ kind: it.kind, from: it.spec.from, out: it.out })), warnings }
}

function writeConfig(root, plan) {
  const file = join(root, '.skillsaw', 'config.json')
  const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
  const config = { ...old, livery: { ...old.livery, ...plan.livery }, tracker: { ...old.tracker, pagesUrl: plan.pagesUrl } }
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, JSON.stringify(config, null, 2) + '\n')
}

/** Writes the title, groups, places and up link of tree.json. Keeps `published`. */
function writeTree(root, plan, items) {
  const file = join(root, 'docs', 'tree.json')
  const tree = JSON.parse(readFileSync(file, 'utf8'))
  const key = it => `${it.kind}/${it.out.split('/').at(-2)}`
  tree.title = plan.tree.title
  tree.owner = plan.owner
  tree.groups = plan.tree.groups
  tree.place = {}
  for (const it of items.filter(x => x.kind === 'prd')) {
    const place = { group: it.spec.group ?? plan.tree.groups[0].id }
    if (it.spec.parent) {
      const parent = items.find(x => x.spec.from === it.spec.parent)
      tree.place[key(it)] = { parent: key(parent), ...(it.spec.order !== undefined && { order: it.spec.order }) }
      continue
    }
    if (it.spec.order !== undefined) place.order = it.spec.order
    tree.place[key(it)] = place
  }
  if (plan.up) tree.up = plan.up
  writeFileSync(file, JSON.stringify(tree, null, 2) + '\n')
}

// ---- the references in the other files ----

/**
 * The text of a file with each reference to a converted Markdown file changed to its page.
 * A reference is a path that ends in the name of the Markdown file and that, from the folder of
 * the file or from the root, names that file. Returns { text, left } (`left`: the mentions that
 * name no converted file, such as a bare file name).
 */
export function rewriteRefs(text, file, moved, plan) {
  const left = []
  if (plan?.repo && plan.pagesUrl) {
    // A GitHub link to a converted file goes to its page on the Pages site.
    const gh = new RegExp(`https://github\\.com/${plan.repo.replace('.', '\\.')}/(?:blob|tree)/[\\w.-]+/([\\w./@-]+\\.md)(#[\\w-]*)?`, 'g')
    text = text.replace(gh, (all, path, hash = '') => {
      const page = moved.get(path)
      if (!page) return all
      const anchor = hash && page.anchors.get(hash.slice(1)) ? `#${page.anchors.get(hash.slice(1))}` : ''
      return `${plan.pagesUrl.replace(/\/$/, '')}/${page.out}${anchor}`
    })
  }
  const names = [...new Set([...moved.keys()].map(p => posix.basename(p)))]
  if (!names.length) return { text, left }
  const nameRe = names.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const re = new RegExp(`((?:\\.{0,2}/|[\\w@.-]+/)*)(${nameRe})(#[\\w-]*)?(?![\\w-])`, 'g')
  const out = text.replace(re, (all, prefix, name, hash = '', at, whole) => {
    const before = whole[at - 1] ?? ''
    if (/[\w./-]/.test(before)) return all
    const asRel = posix.normalize(posix.join(posix.dirname(file), prefix + name))
    const asRoot = posix.normalize(prefix.replace(/^\.?\//, '') + name)
    const hit = moved.has(asRel) ? ['rel', asRel] : moved.has(asRoot) ? ['root', asRoot] : undefined
    if (!hit) {
      left.push(all)
      return all
    }
    const page = moved.get(hit[1])
    const anchor = hash ? (page.anchors.get(hash.slice(1)) ? `#${page.anchors.get(hash.slice(1))}` : '') : ''
    // The target of a Markdown link opens the page on the Pages site: GitHub and npm show the
    // source of an HTML file. A path in text (a comment, a table cell) stays a repo path.
    const lineStart = whole.lastIndexOf('\n', at - 1) + 1
    const isTarget = /\]\(<?$/.test(whole.slice(Math.max(0, at - 3), at)) || /^\s*\[[^\]]+\]:\s*<?$/.test(whole.slice(lineStart, at))
    if (isTarget && /\.mdx?$/i.test(file) && plan?.pagesUrl) return `${plan.pagesUrl.replace(/\/$/, '')}/${page.out}${anchor}`
    if (hit[0] === 'rel') {
      let rel = posix.relative(posix.dirname(file), page.out)
      if (prefix.startsWith('./') && !rel.startsWith('.')) rel = `./${rel}`
      return rel + anchor
    }
    return page.out + anchor
  })
  return { text: out, left }
}

/**
 * Deletes the converted Markdown files and changes each reference to them in the tracked text
 * files of the repo (not in the new pages). Returns the mentions that it could not change.
 */
export function finish(root, plan, pages, cli = defaultCli()) {
  root = resolve(root)
  const moved = new Map()
  const specs = new Map([...(plan.prd ?? []).map(p => [p.from, p.map])])
  for (const p of pages) {
    const doc = splitDoc(readFileSync(join(root, p.from), 'utf8'))
    const titles = sectionTitles(readTemplate(cli, p.kind))
    const d = p.kind === 'adr' ? takeAdrMeta(doc).doc : doc
    moved.set(p.from, { out: p.out, anchors: anchorsOf(d, placeSections(p.kind, d.sections, specs.get(p.from) ?? plan.adr?.map), titles) })
  }
  for (const p of pages) rmSync(join(root, p.from))
  const left = []
  const files = git(root, 'ls-files').split('\n').filter(Boolean)
  const newPages = new Set(pages.map(p => p.out))
  for (const f of files) {
    if (newPages.has(f) || f.startsWith('docs/adr/') && f.endsWith('.html') || f.startsWith('docs/prd/') || f === 'docs/index.html') continue
    if (!existsSync(join(root, f)) || /\.(png|jpe?g|gif|webp|ico|woff2?|ttf|wasm|gz|zip|lock)$/i.test(f) || f.endsWith('pnpm-lock.yaml')) continue
    const text = readFileSync(join(root, f), 'utf8')
    if (text.includes('\u0000')) continue
    const r = rewriteRefs(text, f, moved, plan)
    if (r.text !== text) writeFileSync(join(root, f), r.text)
    for (const l of r.left) left.push(`${f}: ${l}`)
  }
  return left
}

// ---- CLI ----

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const opt = name => {
    const i = args.indexOf(name)
    if (i < 0) return undefined
    const v = args[i + 1]
    args.splice(i, 2)
    return v
  }
  const cliOpt = opt('--cli')
  const today = opt('--today') ?? new Date().toISOString().slice(0, 10)
  const [root, planFile] = args
  if (!root || !planFile) {
    console.error('usage: node convert-md.mjs <repo root> <plan.json> [--cli <skillsaw cli.js>] [--today YYYY-MM-DD]')
    process.exit(2)
  }
  let cli
  try {
    cli = cliOpt ? resolve(cliOpt) : defaultCli()
  } catch (e) {
    console.error(`✗ ${e.message}`)
    process.exit(1)
  }
  const plan = JSON.parse(readFileSync(planFile, 'utf8'))
  const { pages, warnings } = convert(root, plan, { cli, today })
  const left = finish(root, plan, pages, cli)
  run(cli, resolve(root), 'tree', 'build')
  for (const p of pages) console.log(`${p.from} → ${p.out}`)
  for (const w of warnings) console.log(`warning: ${w}`)
  for (const l of left) console.log(`not changed: ${l}`)
}
