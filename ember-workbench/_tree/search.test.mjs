// Tests for the search of the Workbench page: search-core.js (the engine of the build and of the
// palette) and search-build.mjs (the sections of a page, the index, the vectors and the model file).
// Run: npm test (in ember-workbench/_tree/, after npm install).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { importSkillsaw } from './skillsaw.mjs'
import { MODEL, core as S, packModel, pageSections, readVocab, searchIndex, searchVectors } from './search-build.mjs'
import { MODEL_FILE } from './workbench-tree.mjs'

const { parse } = await importSkillsaw()

const close = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps

test('pack and unpack keep the header, the scales and the int8 rows, also from a pooled Node Buffer', () => {
  const vectors = [new Float32Array([0.5, -1, 0.25]), new Float32Array([0, 0, 0]), new Float32Array([2, 1, -2])]
  const { scales, rows } = S.quantize(vectors, 3)
  assert.deepEqual([...rows.slice(0, 3)], [64, -127, 32])
  assert.equal(scales[1], 1, 'a zero row has the scale 1, not 0 or NaN')
  const bin = S.pack({ kind: 'vectors', dims: 3, count: 3, note: 'é' }, scales, rows)
  // readFileSync gives a Buffer that can be a view into a shared pool: its slice is not a copy
  const file = join(mkdtempSync(join(tmpdir(), 'wbs-')), 'v.bin')
  writeFileSync(file, bin)
  const back = S.unpack(readFileSync(file))
  assert.equal(back.header.note, 'é')
  assert.ok(close(back.scales[0], scales[0]) && close(back.scales[2], scales[2]))
  assert.deepEqual([...back.rows], [...rows])
  assert.throws(() => S.unpack(new Uint8Array(12)), /not a WBS1 file/)
  assert.throws(() => S.unpack(bin.subarray(0, bin.length - 1)), /too short/)
})

test('the BERT normalizer and pre-tokenizer remove accents and control characters, and split punctuation', () => {
  assert.equal(S.bertNormalize('Café NAÏVE\tx\u0007y'), 'cafe naive xy')
  assert.equal(S.bertNormalize('中文'), ' 中  文 ')
  assert.deepEqual(S.bertWords(S.bertNormalize("useForm() @millwork-ts/codec: 'money'")), ['useform', '(', ')', '@', 'millwork', '-', 'ts', '/', 'codec', ':', "'", 'money', "'"])
})

test('a Model2Vec model: greedy WordPiece, no [UNK], the mean of the rows, then unit length', () => {
  const vocab = ['[PAD]', '[UNK]', 'un', '##able', 'able', 'x', '##s']
  const table = [[0, 0], [9, 9], [1, 0], [0, 1], [0, 1], [3, 4], [1, 1]]
  const { scales, rows } = S.quantize(table, 2)
  const model = S.createModel(S.unpack(S.pack({ dims: 2, count: vocab.length, unk: '[UNK]', vocab }, scales, rows)))
  assert.deepEqual(model.tokenize('Unable ables zz x'), [2, 3, 4, 6, 5], 'zz is [UNK] and is dropped')
  const v = model.encode('x')
  assert.ok(close(v[0], 0.6, 1e-2) && close(v[1], 0.8, 1e-2))
  assert.deepEqual([...model.encode('zz')], [0, 0], 'a text of [UNK] only gives the zero vector')
})

test('the int8 potion-base-8M gives the token ids and the vectors of model2vec (Python)', { skip: !existsSync(MODEL_FILE) && 'no model.bin' }, () => {
  const model = S.createModel(S.unpack(readFileSync(MODEL_FILE)))
  assert.equal(model.header.sha256, MODEL.sha256)
  assert.equal(model.dims, MODEL.dims)
  // Reference values: model2vec 0.12.0 and tokenizers 0.23.3, StaticModel.from_pretrained(potion-base-8M)
  const cases = [
    ['How do forms validate their fields?', [1135, 1085, 2602, 8404, 2692, 1043, 3255, 35], [-0.0712, 0.3318, -0.1925, -0.1314, 0.0602, 0.0952]],
    ['Café naïve résumé — Ünïcödé façade', [6674, 14749, 12752, 523, 26266, 7514], [0.0643, 0.0307, -0.2104, -0.0666, -0.1142, 0.1398]],
    ["useForm() and @millwork-ts/codec: 'money', \"dates\"", [1230, 13198, 12, 13, 1004, 36, 3977, 5204, 17, 23535, 19, 2648, 1284, 30, 11, 1775, 11, 16, 6, 4252, 6], [0.1132, 0.1507, -0.0972, -0.2616, 0.0823, 0.0275]],
    // The tokenizer gives [UNK] (id 1) for 字 and 符; model2vec drops it.
    ['中文字符 and 日本語 text mixed with English', [752, 867, 1004, 870, 882, 956, 2799, 2822, 1013, 1400], [0.0184, -0.0533, -0.1844, -0.1702, 0.112, 0.1326]],
  ]
  for (const [text, ids, head] of cases) {
    assert.deepEqual(model.tokenize(text), ids, text)
    const v = model.encode(text)
    head.forEach((x, j) => assert.ok(close(v[j], x, 0.004), `${text}: [${j}] ${v[j]} is not ${x}`))
  }
})

test('the Porter stemmer joins the forms of a word; a word with a digit stays as it is', () => {
  const pairs = { caresses: 'caress', ponies: 'poni', relational: 'relat', migrations: 'migrat', migrate: 'migrat', migrating: 'migrat', hopping: 'hop', filing: 'file', happy: 'happi', generalization: 'gener' }
  for (const [w, s] of Object.entries(pairs)) assert.equal(S.porter(w), s, w)
  assert.equal(S.stem('es2022'), 'es2022')
  const words = S.words('The useForm hook')
  assert.deepEqual(words.map((w) => [w.word, w.term]), [['the', ''], ['useform', 'useform'], ['use', 'us'], ['form', 'form'], ['hook', 'hook']])
})

/** A small index: two projects, three pages. */
function smallIndex() {
  return {
    projects: [{ slug: 'millwork', name: 'Millwork', href: '#t-millwork' }, { slug: 'ember-lattice', name: 'Lattice', href: '#t-ember-lattice' }],
    kinds: { adr: 'ADR', prd: 'PRD' },
    docs: [
      { p: 0, k: 'adr', t: 'Codecs use kind field', s: 'Accepted', u: 'https://x/millwork/adr/1/index.html' },
      { p: 0, k: 'prd', t: 'Millwork: plan', s: 'Shipped', u: 'https://x/millwork/prd/plan/index.html' },
      { p: 1, k: 'adr', t: 'Row recycling', s: 'Accepted', u: 'https://x/lattice/adr/2/index.html' },
    ],
    chunks: [
      { d: 0, h: '', a: '', x: 'Each codec registers as a transformation.' },
      { d: 0, h: 'Decision', a: 'decision', x: 'The money codec stores a decimal string, and the date codec stores ISO text.' },
      { d: 1, h: 'Validation', a: 'validation', x: 'The schema validates the raw form. Migrations of old records run on read.' },
      { d: 2, h: 'Context', a: 'context', x: 'The grid recycles rows while the user scrolls, so the DOM stays small.' },
    ],
  }
}

test('full text search: stems, the prefix of the last word, typos, phrases and the hits of each page', () => {
  const engine = { index: S.createIndex(smallIndex()) }
  const top = (q, opts) => S.search(engine, q, { mode: 'text', ...opts })
  let r = top('money codecs')
  assert.equal(r.groups[0].title, 'Codecs use kind field')
  assert.equal(r.groups[0].hits[0].anchor, 'decision')
  assert.equal(r.groups[0].hits[0].href, 'https://x/millwork/adr/1/index.html#decision')
  assert.ok(r.terms.has('monei') && r.terms.has('codec'))
  assert.equal(top('migrating').groups[0].hits[0].anchor, 'validation', 'migrating finds Migrations')
  assert.equal(top('sch').groups[0].hits[0].anchor, 'validation', 'the last word is a prefix: sch finds schema')
  assert.equal(top('sch ').groups.length, 0, 'a word with a space after it is not a prefix')
  assert.equal(top('valid ').groups[0].hits[0].anchor, 'validation', 'valid is the stem of validates')
  assert.equal(top('recycels').groups[0].title, 'Row recycling', 'one typo')
  assert.equal(top('"decimal string"').groups[0].hits[0].anchor, 'decision')
  assert.equal(top('"string decimal"').groups.length, 0, 'a quoted phrase must be in the text')
  assert.deepEqual(top('the and of').groups, [], 'stop words only')
  assert.equal(top('codec', { sections: 1 }).groups[0].hits.length, 1)
})

test('@tool and #kind filter the pages, give suggestions, and list the pages with no words', () => {
  const engine = { index: S.createIndex(smallIndex()) }
  const r = S.search(engine, '@mill codec', { mode: 'text' })
  assert.deepEqual(r.groups.map((g) => g.project), ['Millwork'])
  assert.deepEqual(S.search(engine, '@lattice codec', { mode: 'text' }).groups, [])
  assert.deepEqual(S.search(engine, '#prd', { mode: 'text' }).groups.map((g) => g.title), ['Millwork: plan'])
  assert.deepEqual(S.search(engine, '@lat', { mode: 'text' }).suggestions, [{ mark: '@', value: 'lattice', label: 'Lattice' }], 'ember- is optional')
  assert.deepEqual(S.search(engine, 'codec #', { mode: 'text' }).suggestions.map((s) => s.value), ['adr', 'prd'])
  assert.deepEqual(S.search(engine, '@millwork ', { mode: 'text' }).suggestions, [], 'a filter with a space after it is done')
  assert.equal(S.search(engine, '@nothing', { mode: 'text' }).query.projects[0].ids.length, 0)
})

test('hybrid search joins the full text hits and the vector hits, and marks each one', () => {
  const index = S.createIndex(smallIndex())
  // A model of three words: "cash" is near "money" in meaning, and not in the text.
  const vocab = ['[UNK]', 'cash', 'money', 'grid']
  const model = S.createModel(S.unpack(S.pack({ dims: 2, count: 4, unk: '[UNK]', vocab }, ...Object.values(S.quantize([[0, 0], [1, 0.1], [1, 0], [0, 1]], 2)))))
  const sectionVectors = [[0.2, 1], [1, 0], [0.1, 1], [0, 1]].map((v) => model.encode(v[0] > v[1] ? 'money' : 'grid'))
  const q = S.quantize(sectionVectors, 2)
  const vectors = S.unpack(S.pack({ dims: 2, count: 4 }, q.scales, q.rows))
  const engine = { index, model, vectors }
  const r = S.search(engine, 'cash', { mode: 'hybrid' })
  assert.equal(r.vector, true)
  assert.equal(r.groups[0].hits[0].anchor, 'decision')
  assert.deepEqual(r.groups[0].hits[0].match, { text: false, vector: true })
  const both = S.search(engine, 'money', { mode: 'hybrid' }).groups[0].hits[0]
  assert.deepEqual(both.match, { text: true, vector: true })
  assert.deepEqual(S.search(engine, 'cash', { mode: 'text' }).groups, [])
  assert.equal(S.search({ index }, 'cash', { mode: 'vector' }).vector, false, 'no model: no vector search')
})

test('highlight and snippet mark the words of the query, around the best part of the text', () => {
  const terms = new Set(['codec', 'monei'])
  assert.deepEqual(S.highlight('Money codecs, money!', terms), [{ t: 'Money', mark: true }, { t: ' ' }, { t: 'codecs', mark: true }, { t: ', ' }, { t: 'money', mark: true }, { t: '!' }])
  const long = `${'filler '.repeat(60)}the money codec is here ${'tail '.repeat(60)}`
  const parts = S.snippet(long, terms, 80)
  assert.equal(parts[0].t, '…')
  assert.equal(parts.at(-1).t, '…')
  assert.ok(parts.some((p) => p.mark && p.t === 'money'))
  assert.ok(parts.map((p) => p.t).join('').length <= 84)
})

test('pageSections reads the lead, the sections, the h3 and article anchors and the tables of a page', () => {
  const html = `<main class="sheet"><header><div class="overline">Product requirements</div><h1>Plan</h1>
    <p class="lead">The lead of the plan.</p><dl class="meta"><dd data-meta="owner">Joe</dd></dl></header>
    <section id="summary"><h2>Summary</h2><p>First <code>part</code>.</p><button>Copy</button><script>var x = 1</script>
      <h3 id="md-name">Name</h3><p>The name.</p></section>
    <section id="work"><h2>Work items</h2><article id="wi-1"><h3><span class="work-id">WI-1</span>Build it</h3><p>Do it.</p></article><p>After.</p></section>
    <section id="changelog"><h2>Changelog</h2><table><thead><tr><th>Date</th><th>Change</th></tr></thead>
      <tbody><tr><td>2026-12-01</td><td>Made</td></tr></tbody></table></section>
    <section id="long"><h2>Long</h2>${'<p>' + 'word '.repeat(150) + '</p>'}${'<p>' + 'more '.repeat(150) + '</p>'}</section>
    <div hidden><p>Hidden text</p></div></main>`
  const got = pageSections(parse(html))
  assert.deepEqual(got.slice(0, 6), [
    { heading: '', anchor: '', text: 'The lead of the plan.' },
    { heading: 'Summary', anchor: 'summary', text: 'First part.' },
    { heading: 'Summary › Name', anchor: 'md-name', text: 'The name.' },
    { heading: 'Work items › WI-1 Build it', anchor: 'wi-1', text: 'Do it.' },
    { heading: 'Work items', anchor: 'work', text: 'After.' },
    { heading: 'Changelog', anchor: 'changelog', text: '2026-12-01 · Made' },
  ])
  const long = got.filter((s) => s.anchor === 'long')
  assert.equal(long.length, 2, 'a long section goes into parts')
  assert.ok(!got.some((s) => /Hidden|Copy|var x|Joe|Product requirements/.test(s.text)))
})

test('searchIndex drops boilerplate, and searchVectors gives one vector for each section', { skip: !existsSync(MODEL_FILE) && 'no model.bin' }, () => {
  const sec = (text, anchor = 'a') => ({ heading: 'H', anchor, text })
  const pages = ['one', 'two', 'three', 'four'].map((t, i) => ({
    project: 'jig',
    kind: 'adr',
    title: `Page ${t}`,
    status: 'Accepted',
    href: `https://x/${i}`,
    sections: [sec(`The ${t} decision.`), sec('Not recorded in the original ADR.', 'b')],
  }))
  const index = searchIndex({ projects: [{ slug: 'jig', name: 'Jig', href: '#t-jig' }], kinds: { adr: 'ADR' }, pages })
  assert.equal(index.chunks.length, 4, 'the text that is in 4 sections is boilerplate')
  assert.deepEqual(index.docs[0], { p: 0, k: 'adr', t: 'Page one', s: 'Accepted', u: 'https://x/0' })
  assert.match(index.id, /^[0-9a-f]{16}$/)
  const model = S.createModel(S.unpack(readFileSync(MODEL_FILE)))
  const v = S.unpack(searchVectors(model, index))
  assert.deepEqual([v.header.kind, v.header.count, v.header.dims, v.header.id, v.header.model], ['vectors', 4, 256, index.id, MODEL.sha256])
})

test('packModel refuses a table with a different sha256; readVocab needs a lowercase WordPiece tokenizer', () => {
  assert.throws(() => packModel({ safetensors: Buffer.from('not the model'), vocab: [] }), /has sha256 [0-9a-f]+, not f65d0f32/)
  const tok = { model: { type: 'WordPiece', vocab: { a: 0, b: 1 } }, normalizer: { type: 'BertNormalizer', lowercase: true }, pre_tokenizer: { type: 'BertPreTokenizer' } }
  assert.deepEqual(readVocab(JSON.stringify(tok)), ['a', 'b'])
  assert.throws(() => readVocab(JSON.stringify({ ...tok, model: { type: 'BPE' } })), /not WordPiece/)
  assert.throws(() => readVocab(JSON.stringify({ ...tok, normalizer: { type: 'BertNormalizer', lowercase: false } })), /lowercase/)
  assert.deepEqual(readVocab('[PAD]\n[UNK]\nx\n', 'vocab.txt'), ['[PAD]', '[UNK]', 'x'])
})
