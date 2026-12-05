// The search files of the Workbench page, for the palette (palette.js):
//
//   search/index.json    the projects, the pages and the text of each section of each page
//   search/vectors.bin   one int8 vector for each section (Model2Vec potion-base-8M, 256 values)
//   search/model.bin     the int8 table of the model, for the vector of a query in the browser
//
// The page has no server, so the browser does each search: the full text search with the text of
// index.json, and the vector search with the vector of the query (from model.bin) and vectors.bin.
// Both sides use search-core.js, so a query and a section get their vectors in the same way.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import './search-core.js'

const S = globalThis.WorkbenchSearch
export const core = S

/** The model: minishlab/potion-base-8M (MIT), a Model2Vec model distilled from BAAI/bge-base-en-v1.5. */
export const MODEL = {
  name: 'minishlab/potion-base-8M',
  url: 'https://huggingface.co/minishlab/potion-base-8M/resolve/main/',
  // The sha256 of model.safetensors: the Hugging Face LFS pointer of the model gives it.
  sha256: 'f65d0f325faadc1e121c319e2faa41170d3fa07d8c89abd48ca5358d9a223de2',
  rows: 29528,
  dims: 256,
}

/** A section with more text than this goes into two or more parts. */
const MAX = 900
/** A text that is in this many sections or more is boilerplate, such as "Not recorded in the original plan". */
const BOILERPLATE = 4

const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const flat = (text) => String(text ?? '').split(/\s+/).filter(Boolean).join(' ')

// ---- the model ----

/** The embedding table of model.safetensors: a Float32Array of rows × dims. */
export function readSafetensors(bytes) {
  const buf = Buffer.from(bytes)
  const length = Number(buf.readBigUInt64LE(0))
  const header = JSON.parse(buf.subarray(8, 8 + length).toString('utf8'))
  const t = header.embeddings
  if (!t || t.dtype !== 'F32' || t.shape?.length !== 2) throw new Error('model.safetensors: no F32 "embeddings" tensor')
  const [rows, dims] = t.shape
  const [from, to] = t.data_offsets
  const data = buf.subarray(8 + length + from, 8 + length + to)
  if (data.length !== rows * dims * 4) throw new Error('model.safetensors: the tensor has the wrong size')
  const out = new Float32Array(rows * dims)
  for (let i = 0; i < rows * dims; i++) out[i] = data.readFloatLE(i * 4)
  return { rows, dims, data: out }
}

/** The vocabulary, one token for each row: from tokenizer.json (WordPiece) or from vocab.txt. */
export function readVocab(text, name = 'tokenizer.json') {
  if (name.endsWith('.txt')) return text.split('\n').filter((line, i, all) => line || i < all.length - 1)
  const tok = JSON.parse(text)
  if (tok.model?.type !== 'WordPiece') throw new Error(`${name}: the model is not WordPiece`)
  if (tok.normalizer?.type !== 'BertNormalizer' || !tok.normalizer.lowercase) throw new Error(`${name}: the normalizer is not a lowercase BertNormalizer`)
  if (tok.pre_tokenizer?.type !== 'BertPreTokenizer') throw new Error(`${name}: the pre-tokenizer is not BertPreTokenizer`)
  const vocab = []
  for (const [token, id] of Object.entries(tok.model.vocab)) vocab[id] = token
  if (vocab.some((t) => t === undefined)) throw new Error(`${name}: the vocabulary has a gap`)
  return vocab
}

/** model.bin from the files of the model: the int8 table, the scale of each row and the vocabulary. */
export function packModel({ safetensors, vocab }) {
  const hash = sha256(safetensors)
  if (hash !== MODEL.sha256) throw new Error(`model.safetensors has sha256 ${hash}, not ${MODEL.sha256}`)
  const { rows, dims, data } = readSafetensors(safetensors)
  if (vocab.length !== rows) throw new Error(`the vocabulary has ${vocab.length} tokens, and the table has ${rows} rows`)
  const vectors = Array.from({ length: rows }, (_, i) => data.subarray(i * dims, (i + 1) * dims))
  const { scales, rows: q } = S.quantize(vectors, dims)
  const header = { kind: 'model', name: MODEL.name, sha256: hash, dims, count: rows, unk: '[UNK]', maxTokens: 512, vocab }
  return S.pack(header, scales, q)
}

/** Reads model.bin. */
export function loadModel(file) {
  const model = S.createModel(S.unpack(readFileSync(file)))
  if (model.header.kind !== 'model') throw new Error(`${file} is not a model file`)
  return model
}

/** The model files from Hugging Face (the sha256 of the table must agree), or from a folder. */
export async function fetchModel(from) {
  if (from) {
    const read = (name) => (existsSync(`${from}/${name}`) ? readFileSync(`${from}/${name}`) : null)
    const safetensors = read('model.safetensors')
    if (!safetensors) throw new Error(`no model.safetensors in ${from}`)
    const tok = read('tokenizer.json')
    const txt = read('vocab.txt')
    if (!tok && !txt) throw new Error(`no tokenizer.json or vocab.txt in ${from}`)
    return { safetensors, vocab: tok ? readVocab(tok.toString('utf8')) : readVocab(txt.toString('utf8'), 'vocab.txt') }
  }
  const get = async (name) => {
    const r = await fetch(MODEL.url + name)
    if (!r.ok) throw new Error(`${MODEL.url}${name}: HTTP ${r.status}`)
    return Buffer.from(await r.arrayBuffer())
  }
  const [safetensors, tok] = await Promise.all([get('model.safetensors'), get('tokenizer.json')])
  return { safetensors, vocab: readVocab(tok.toString('utf8')) }
}

// ---- the sections of a page ----

const SKIP = new Set(['script', 'style', 'svg', 'button', 'nav', 'template', 'noscript', 'select', 'input', 'textarea', 'thead', 'h1'])
const BLOCK = new Set(['p', 'li', 'dt', 'dd', 'pre', 'blockquote', 'figcaption', 'caption', 'h5', 'h6', 'summary', 'label'])

/** The text of a node, without scripts, styles and controls. */
function textOf(node) {
  if (typeof node === 'string') return node
  if (SKIP.has(node.tag)) return ''
  const sep = BLOCK.has(node.tag) || node.tag === 'td' || node.tag === 'th' || node.tag === 'br' || node.tag === 'div' ? ' ' : ''
  // An id badge, such as <span class="req-id">FR-11</span>Inline comments, is a separate word.
  const badge = [...node.classes()].some((c) => c.endsWith('-id')) ? ' ' : ''
  return sep + node.children.map(textOf).join('') + sep + badge
}

/**
 * The sections of a skillsaw page, in page order: { heading, anchor, text }. The lead of the page is
 * the first section, with no heading and no anchor. A section with an id, an article with an id and
 * an h2 or h3 with an id start a new section; a long section goes into parts of about 900 characters.
 */
export function pageSections(doc) {
  const main = doc.findAll('main')[0] ?? doc
  const out = []
  const lead = flat(main.findAll(undefined, 'lead')[0] ? textOf(main.findAll(undefined, 'lead')[0]) : '')
  if (lead) out.push({ heading: '', anchor: '', parts: [lead], size: lead.length })
  const state = { anchor: '', h2: '', h3: '' }
  let cur = null
  const push = (text) => {
    const t = flat(text)
    if (!t) return
    if (!cur || (cur.size + t.length > MAX && cur.size > 0)) {
      cur = { heading: [state.h2, state.h3].filter(Boolean).join(' › '), anchor: state.anchor, parts: [], size: 0 }
      out.push(cur)
    }
    cur.parts.push(t)
    cur.size += t.length + 1
  }
  const visit = (node) => {
    for (const ch of node.children) {
      if (typeof ch === 'string') {
        push(ch)
        continue
      }
      const tag = ch.tag
      if (SKIP.has(tag) || 'hidden' in ch.attrs) continue
      if (tag === 'header' && ch.parent === main) continue
      if ((tag === 'section' || tag === 'article') && ch.attrs.id) {
        const saved = { ...state }
        state.anchor = ch.attrs.id
        if (tag === 'section') state.h2 = state.h3 = ''
        cur = null
        visit(ch)
        Object.assign(state, saved)
        cur = null
      } else if (tag === 'h2') {
        state.h2 = flat(textOf(ch))
        state.h3 = ''
        if (ch.attrs.id) state.anchor = ch.attrs.id
        cur = null
      } else if (tag === 'h3' || tag === 'h4') {
        state.h3 = flat(textOf(ch))
        if (ch.attrs.id) state.anchor = ch.attrs.id
        cur = null
      } else if (BLOCK.has(tag)) push(textOf(ch))
      else if (tag === 'tr') push(ch.elements().map((td) => flat(textOf(td))).filter(Boolean).join(' · '))
      else visit(ch)
    }
  }
  visit(main)
  return out.map(({ heading, anchor, parts }) => ({ heading, anchor, text: parts.join(' ') })).filter((s) => s.text)
}

// ---- the index ----

/**
 * The data of search/index.json. `pages` is [{ project, kind, title, status, href, sections }], and
 * `projects` is [{ slug, name, href }]. With `part` (the bundle viewer), each href is a route such as
 * #skillsaw-prd-x, and the href of a section is the route, `part` and the id: #skillsaw-prd-x--FR-4. A text that is in BOILERPLATE sections or more is not in it.
 */
export function searchIndex({ projects, kinds, pages, part = '' }) {
  const seen = new Map()
  for (const p of pages) for (const s of p.sections) seen.set(s.text, (seen.get(s.text) ?? 0) + 1)
  const slugs = projects.map((p) => p.slug)
  const docs = []
  const chunks = []
  for (const page of pages) {
    const d = docs.length
    docs.push({ p: slugs.indexOf(page.project), k: page.kind, t: page.title, s: page.status, u: page.href })
    for (const s of page.sections) if (seen.get(s.text) < BOILERPLATE) chunks.push({ d, h: s.heading, a: s.anchor, x: s.text })
  }
  const id = sha256(JSON.stringify(chunks.map((c) => [docs[c.d].t, c.h, c.x]))).slice(0, 16)
  // `part`: the hrefs are routes of the bundle viewer (#<page>), and a section is #<page><part><id>.
  return { v: 1, id, model: { name: MODEL.name, sha256: MODEL.sha256 }, ...(part ? { part } : {}), projects, kinds, docs, chunks }
}

/** The text that gives the vector of a section: the title of the page, the heading and the text. */
export const vectorText = (index, chunk) => [index.docs[chunk.d].t, chunk.h, chunk.x].filter(Boolean).join('. ')

/** search/vectors.bin for an index: one unit vector for each section. */
export function searchVectors(model, index) {
  const vectors = index.chunks.map((c) => model.encode(vectorText(index, c)))
  const { scales, rows } = S.quantize(vectors, model.dims)
  return S.pack({ kind: 'vectors', id: index.id, model: model.header.sha256, dims: model.dims, count: vectors.length }, scales, rows)
}
