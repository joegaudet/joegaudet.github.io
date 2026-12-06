// The search engine of the Workbench knowledge base: full text search (BM25) and vector search
// (Model2Vec static embeddings), and a hybrid of the two (reciprocal rank fusion).
//
// It is a classic script with no imports. The build (search-build.mjs) imports it in Node to make the
// vectors of the pages, and workbench-tree.mjs puts it into the page for the palette (palette.js).
// Thus a query and a page get their vectors from the same code and the same int8 table.
// It sets globalThis.WorkbenchSearch.
;(() => {
  'use strict'

  // ---- binary files ----
  // "WBS1", the byte length of a JSON header (uint32 LE), the header, zero bytes up to a multiple of 4,
  // one float32 scale for each row, then the int8 rows. A value is row[i] * scale.
  const MAGIC = [0x57, 0x42, 0x53, 0x31]

  /** The int8 rows and the float32 scales of float vectors of `dims` values each. */
  function quantize(vectors, dims) {
    const scales = new Float32Array(vectors.length)
    const rows = new Int8Array(vectors.length * dims)
    vectors.forEach((v, i) => {
      let max = 0
      for (let j = 0; j < dims; j++) max = Math.max(max, Math.abs(v[j]))
      const scale = max / 127 || 1
      scales[i] = scale
      for (let j = 0; j < dims; j++) rows[i * dims + j] = Math.round(v[j] / scale)
    })
    return { scales, rows }
  }

  /** One binary file: the header, the scales and the rows. */
  function pack(header, scales, rows) {
    const json = new TextEncoder().encode(JSON.stringify(header))
    const start = (8 + json.length + 3) & ~3
    const out = new Uint8Array(start + scales.byteLength + rows.byteLength)
    out.set(MAGIC, 0)
    new DataView(out.buffer).setUint32(4, json.length, true)
    out.set(json, 8)
    out.set(new Uint8Array(scales.buffer, scales.byteOffset, scales.byteLength), start)
    out.set(new Uint8Array(rows.buffer, rows.byteOffset, rows.byteLength), start + scales.byteLength)
    return out
  }

  /** Reads a file of `pack`. It throws on a file of a different format. */
  function unpack(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer)
    if (bytes.length < 8 || MAGIC.some((b, i) => bytes[i] !== b)) throw new Error('not a WBS1 file')
    const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true)
    const header = JSON.parse(new TextDecoder().decode(bytes.subarray(8, 8 + length)))
    const start = (8 + length + 3) & ~3
    const count = header.count
    const size = count * 4 + count * header.dims
    if (bytes.length < start + size) throw new Error('the WBS1 file is too short')
    // A copy, at offset 0 of its own buffer, so the float32 scales are aligned. (A Node Buffer's
    // slice is a view into a shared pool, not a copy.)
    const copy = new Uint8Array(size)
    copy.set(bytes.subarray(start, start + size))
    return { header, scales: new Float32Array(copy.buffer, 0, count), rows: new Int8Array(copy.buffer, count * 4) }
  }

  // ---- the Model2Vec tokenizer: BertNormalizer, BertPreTokenizer and WordPiece ----
  // The same steps as the Hugging Face tokenizer of potion-base-8M (uncased BERT), and as the
  // `encode` of model2vec: no [CLS] or [SEP], no [UNK], at most 512 tokens, the mean, then unit length.
  const CJK = /[㐀-䶿一-鿿豈-﫿\u{20000}-\u{2A6DF}\u{2A700}-\u{2B73F}\u{2B740}-\u{2B81F}\u{2B820}-\u{2CEAF}\u{2F800}-\u{2FA1F}]/gu
  const PUNCT = /([!-/:-@[-`{-~]|\p{P})/u

  /** The BertNormalizer: clean the text, put spaces around CJK characters, remove accents, lowercase. */
  function bertNormalize(text) {
    return String(text)
      .replace(/[\0�]/g, '')
      .replace(/(?![\t\n\r])\p{C}/gu, '')
      .replace(/\s/gu, ' ')
      .replace(CJK, ' $& ')
      .normalize('NFD')
      .replace(/\p{Mn}/gu, '')
      .toLowerCase()
  }

  /** The BertPreTokenizer: split at white space, and make each punctuation mark a word. */
  function bertWords(normalized) {
    const out = []
    for (const piece of normalized.split(' ')) if (piece) for (const w of piece.split(PUNCT)) if (w) out.push(w)
    return out
  }

  /** A Model2Vec model from the file of `packModel`: `encode(text)` gives a unit vector. */
  function createModel({ header, scales, rows }) {
    const { dims, vocab, unk, maxTokens = 512 } = header
    const ids = new Map(vocab.map((t, i) => [t, i]))
    const unkId = ids.get(unk)
    const cache = new Map()
    function wordpiece(word) {
      const chars = [...word]
      if (chars.length > 100) return [unkId]
      const out = []
      for (let start = 0; start < chars.length; ) {
        let end = chars.length
        let id
        while (start < end) {
          id = ids.get((start ? '##' : '') + chars.slice(start, end).join(''))
          if (id !== undefined) break
          end--
        }
        if (id === undefined) return [unkId]
        out.push(id)
        start = end
      }
      return out
    }
    function tokenize(text) {
      const out = []
      for (const word of bertWords(bertNormalize(text))) {
        let pieces = cache.get(word)
        if (!pieces) {
          pieces = wordpiece(word)
          if (cache.size < 50000) cache.set(word, pieces)
        }
        for (const id of pieces) if (id !== unkId) out.push(id)
      }
      return out.slice(0, maxTokens)
    }
    function encode(text) {
      const v = new Float32Array(dims)
      for (const id of tokenize(text)) {
        const s = scales[id]
        const o = id * dims
        for (let j = 0; j < dims; j++) v[j] += rows[o + j] * s
      }
      return unit(v)
    }
    return { dims, header, tokenize, encode }
  }

  function unit(v) {
    let n = 0
    for (let j = 0; j < v.length; j++) n += v[j] * v[j]
    n = Math.sqrt(n)
    if (n > 0) for (let j = 0; j < v.length; j++) v[j] /= n
    return v
  }

  // ---- words for full text search ----
  const STOP = new Set(
    'a about an and are as at be been but by can could did do does for from had has have how i if in into is it its me my no not of on or our should so than that the their them then there these they this to was we were what when where which who why will with would you your'.split(' '),
  )
  const WORD = /[\p{L}\p{N}]+/gu
  const fold = (w) => w.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase()

  // The Porter stemmer (M. F. Porter, 1980), so "migrations", "migrate" and "migrating" are one term.
  const STEP2 = { ational: 'ate', tional: 'tion', enci: 'ence', anci: 'ance', izer: 'ize', bli: 'ble', alli: 'al', entli: 'ent', eli: 'e', ousli: 'ous', ization: 'ize', ation: 'ate', ator: 'ate', alism: 'al', iveness: 'ive', fulness: 'ful', ousness: 'ous', aliti: 'al', iviti: 'ive', biliti: 'ble', logi: 'log' }
  const STEP3 = { icate: 'ic', ative: '', alize: 'al', iciti: 'ic', ical: 'ic', ful: '', ness: '' }
  const CONS = '[^aeiou]'
  const VOW = '[aeiouy]'
  const C = `${CONS}[^aeiouy]*`
  const V = `${VOW}[aeiou]*`
  const MGR0 = new RegExp(`^(${C})?${V}${C}`)
  const MEQ1 = new RegExp(`^(${C})?${V}${C}(${V})?$`)
  const MGR1 = new RegExp(`^(${C})?${V}${C}${V}${C}`)
  const SV = new RegExp(`^(${C})?${VOW}`)
  const CVC = new RegExp(`^${C}${VOW}[^aeiouwxy]$`)
  const stems = new Map()

  function porter(word) {
    if (word.length < 3) return word
    let w = word
    const y = w[0] === 'y'
    if (y) w = 'Y' + w.slice(1)
    let m
    if ((m = /^(.+?)(ss|i)es$/.exec(w))) w = m[1] + m[2]
    else if ((m = /^(.+?)([^s])s$/.exec(w))) w = m[1] + m[2]
    if ((m = /^(.+?)eed$/.exec(w))) {
      if (MGR0.test(m[1])) w = w.slice(0, -1)
    } else if ((m = /^(.+?)(ed|ing)$/.exec(w)) && SV.test(m[1])) {
      w = m[1]
      if (/(at|bl|iz)$/.test(w)) w += 'e'
      else if (/([^aeiouylsz])\1$/.test(w)) w = w.slice(0, -1)
      else if (CVC.test(w)) w += 'e'
    }
    if ((m = /^(.+?)y$/.exec(w)) && SV.test(m[1])) w = m[1] + 'i'
    if ((m = /^(.+?)(ational|tional|enci|anci|izer|bli|alli|entli|eli|ousli|ization|ation|ator|alism|iveness|fulness|ousness|aliti|iviti|biliti|logi)$/.exec(w)) && MGR0.test(m[1]))
      w = m[1] + STEP2[m[2]]
    if ((m = /^(.+?)(icate|ative|alize|iciti|ical|ful|ness)$/.exec(w)) && MGR0.test(m[1])) w = m[1] + STEP3[m[2]]
    if ((m = /^(.+?)(al|ance|ence|er|ic|able|ible|ant|ement|ment|ent|ou|ism|ate|iti|ous|ive|ize)$/.exec(w))) {
      if (MGR1.test(m[1])) w = m[1]
    } else if ((m = /^(.+?)(s|t)(ion)$/.exec(w)) && MGR1.test(m[1] + m[2])) w = m[1] + m[2]
    if ((m = /^(.+?)e$/.exec(w)) && (MGR1.test(m[1]) || (MEQ1.test(m[1]) && !CVC.test(m[1])))) w = m[1]
    if (/ll$/.test(w) && MGR1.test(w)) w = w.slice(0, -1)
    return y ? 'y' + w.slice(1) : w
  }

  /** The search term of a folded word: its Porter stem. A word with a digit stays as it is. */
  function stem(word) {
    let s = stems.get(word)
    if (s === undefined) {
      s = /\d/.test(word) || !/^[a-z]+$/.test(word) ? word : porter(word)
      if (stems.size < 100000) stems.set(word, s)
    }
    return s
  }

  /**
   * The words of a text, with their place: { word (folded), term (stem), start, end }. A camelCase word
   * also gives its parts (useForm: useform, use, form). Stop words have no term.
   */
  function words(text) {
    const out = []
    for (const m of String(text).matchAll(WORD)) {
      const raw = m[0]
      const at = { start: m.index, end: m.index + raw.length }
      const add = (w) => {
        const word = fold(w)
        out.push({ word, term: STOP.has(word) ? '' : stem(word), ...at })
      }
      add(raw)
      if (/\p{Ll}\p{Lu}/u.test(raw)) for (const part of raw.split(/(?<=\p{Ll})(?=\p{Lu})/u)) add(part)
    }
    return out
  }

  /** The edit distance of a and b, or max + 1 when it is more than max. */
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j)
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]
      let low = i
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
        low = Math.min(low, cur[j])
      }
      if (low > max) return max + 1
      prev = cur
    }
    return prev[b.length]
  }

  // ---- the index ----
  const K1 = 1.2
  const B = 0.75
  /** The weight of a term in each field of a section. */
  const FIELD = { title: 3, heading: 2, meta: 1, text: 1 }

  /**
   * The index of search/index.json:
   *   { projects: [{ slug, name, href }], kinds: { adr: 'ADR', … },
   *     docs: [{ p: project, k: kind, t: title, s: status, u: href }],
   *     chunks: [{ d: doc, h: heading, a: anchor, x: text }] }
   */
  function createIndex(data) {
    const projects = data.projects ?? []
    const kinds = data.kinds ?? {}
    const docs = data.docs ?? []
    const chunks = data.chunks ?? []
    const n = chunks.length
    const postings = new Map()
    const surface = new Map()
    const length = new Float64Array(n)
    const tfOf = (text, weight, into, count) => {
      for (const { word, term } of words(text)) {
        if (!term) continue
        into.set(term, (into.get(term) ?? 0) + weight)
        if (!surface.has(word)) surface.set(word, term)
        if (count) count.n++
      }
      return into
    }
    const docTf = docs.map((d) => {
      const tf = tfOf(d.t, FIELD.title, new Map())
      return tfOf(`${projects[d.p]?.name ?? ''} ${kinds[d.k] ?? d.k}`, FIELD.meta, tf)
    })
    chunks.forEach((ch, i) => {
      const count = { n: 0 }
      const tf = new Map(docTf[ch.d])
      tfOf(ch.h, FIELD.heading, tf)
      tfOf(ch.x, FIELD.text, tf, count)
      length[i] = count.n
      for (const [term, f] of tf) {
        let list = postings.get(term)
        if (!list) postings.set(term, (list = []))
        list.push(i, f)
      }
    })
    const avg = length.reduce((a, b) => a + b, 0) / (n || 1) || 1
    const words_ = [...surface.keys()].sort()
    const idf = (term) => {
      const df = (postings.get(term)?.length ?? 0) / 2
      return Math.log(1 + (n - df + 0.5) / (df + 0.5))
    }
    /** The surface words that start with `prefix`, from the sorted list. */
    function withPrefix(prefix, max = 60) {
      let lo = 0
      let hi = words_.length
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (words_[mid] < prefix) lo = mid + 1
        else hi = mid
      }
      const out = []
      for (let i = lo; i < words_.length && words_[i].startsWith(prefix) && out.length < max; i++) out.push(words_[i])
      return out
    }
    /** The terms for one query word: the word, the words that start with it, or words near it. */
    function expand(word, prefix) {
      const term = stem(word)
      const out = new Map()
      if (postings.has(term)) out.set(term, 1)
      if (prefix && word.length >= 2)
        for (const w of withPrefix(word)) {
          const t = surface.get(w)
          if (!out.has(t)) out.set(t, w === word ? 1 : 0.8)
        }
      if (!out.size && word.length >= 4 && !/\d/.test(word)) {
        const max = word.length >= 8 ? 2 : 1
        for (const w of words_) {
          if (Math.abs(w.length - word.length) > max) continue
          const d = distance(word, w, max)
          if (d <= max) {
            const t = surface.get(w)
            out.set(t, Math.max(out.get(t) ?? 0, d === 1 ? 0.6 : 0.4))
          }
        }
      }
      return out
    }
    /** The BM25 score of each section for the query words: a Map of section to score and matches. */
    function score(queryWords, prefixLast, allow) {
      const per = queryWords.map((w, i) => {
        const terms = expand(w, prefixLast && i === queryWords.length - 1)
        const best = new Map()
        for (const [term, weight] of terms) {
          const list = postings.get(term)
          const w_ = weight * idf(term)
          for (let k = 0; k < list.length; k += 2) {
            const c = list[k]
            if (allow && !allow(c)) continue
            const f = list[k + 1]
            const s = (w_ * f * (K1 + 1)) / (f + K1 * (1 - B + (B * length[c]) / avg))
            if (s > (best.get(c) ?? 0)) best.set(c, s)
          }
        }
        return { terms, best }
      })
      const out = new Map()
      per.forEach(({ best }) => {
        for (const [c, s] of best) {
          const o = out.get(c) ?? { score: 0, matched: 0 }
          o.score += s
          o.matched++
          out.set(c, o)
        }
      })
      for (const o of out.values()) {
        const share = o.matched / per.length
        o.score *= share * share
      }
      return { scores: out, terms: new Set(per.flatMap(({ terms }) => [...terms.keys()])) }
    }
    return { projects, kinds, docs, chunks, size: n, score, postings, surface: words_ }
  }

  // ---- queries ----
  const kindLabel = (index, k) => index.kinds[k] ?? k
  const norm = (s) => fold(String(s)).replace(/[^\p{L}\p{N}]+/gu, '')

  /**
   * A query: the words, "quoted phrases", @project and #kind filters. `open` is the filter at the end
   * of the query that the user still types (for its suggestions).
   */
  function parseQuery(index, query) {
    const q = String(query)
    const projects = []
    const kinds = []
    const phrases = []
    let open = null
    const filters = /(^|\s)([@#])([^\s@#"]*)/g
    let rest = q.replace(/"([^"]+)"?/g, (_, p) => {
      if (p.trim()) phrases.push(p.trim())
      return ' '
    })
    rest = rest.replace(filters, (all, space, mark, name, at, text) => {
      const key = norm(name)
      const end = at + all.length === text.length
      if (end) open = { mark, name }
      if (mark === '@') {
        const found = index.projects.map((p, i) => ({ p, i })).filter(({ p }) => key && (norm(p.slug).startsWith(key) || norm(p.name).startsWith(key) || norm(p.slug).replace(/^ember/, '').startsWith(key)))
        projects.push({ name, ids: found.map((f) => f.i) })
      } else {
        const found = Object.keys(index.kinds).filter((k) => key && (norm(k).startsWith(key) || norm(index.kinds[k]).startsWith(key)))
        kinds.push({ name, ids: found })
      }
      return space
    })
    const text = rest.replace(/\s+/g, ' ').trim()
    const list = words(text)
      .filter((w) => w.term)
      .map((w) => w.word)
    const unique = [...new Set(list)]
    return { text, words: unique, phrases, projects, kinds, open, prefix: unique.length > 0 && !/\s$/.test(q) && /[\p{L}\p{N}]$/u.test(q) }
  }

  /** The suggestions for the filter that the user types: projects for @, kinds for #. */
  function suggest(index, open) {
    if (!open) return []
    const key = norm(open.name)
    if (open.mark === '@')
      return index.projects
        .filter((p) => !key || norm(p.slug).startsWith(key) || norm(p.name).startsWith(key) || norm(p.slug).replace(/^ember/, '').startsWith(key))
        .map((p) => ({ mark: '@', value: norm(p.name), label: p.name }))
    return Object.keys(index.kinds)
      .filter((k) => !key || norm(k).startsWith(key) || norm(index.kinds[k]).startsWith(key))
      .map((k) => ({ mark: '#', value: k, label: index.kinds[k] }))
  }

  /** The cosine of the query vector and each section vector (the rows are unit vectors). */
  function cosines(vectors, q, allow) {
    const { header, scales, rows } = vectors
    const d = header.dims
    const out = []
    for (let i = 0; i < header.count; i++) {
      if (allow && !allow(i)) continue
      let s = 0
      const o = i * d
      for (let j = 0; j < d; j++) s += rows[o + j] * q[j]
      out.push([i, s * scales[i]])
    }
    return out.sort((a, b) => b[1] - a[1])
  }

  const RRF = 60
  /** The vector hits: the best 40, with a cosine of at least 0.3 and of at least 75% of the best. */
  const VECTOR = { top: 40, min: 0.3, share: 0.75 }

  /**
   * Searches the index. `mode` is hybrid, text or vector. Vector search needs `model` and `vectors`.
   * The result has the pages in order, and for each page its best sections (at most `sections`).
   */
  function search(engine, query, { mode = 'hybrid', limit = 12, sections = 3 } = {}) {
    const { index, model, vectors } = engine
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now()
    const q = parseQuery(index, query)
    const projectSet = q.projects.length ? new Set(q.projects.flatMap((f) => f.ids)) : null
    const kindSet = q.kinds.length ? new Set(q.kinds.flatMap((f) => f.ids)) : null
    const phrases = q.phrases.map(fold)
    const haystack = (c) => fold(`${index.docs[index.chunks[c].d].t} ${index.chunks[c].h} ${index.chunks[c].x}`)
    const allow =
      projectSet || kindSet || phrases.length
        ? (c) => {
            const d = index.docs[index.chunks[c].d]
            if (projectSet && !projectSet.has(d.p)) return false
            if (kindSet && !kindSet.has(d.k)) return false
            if (phrases.length) {
              const h = haystack(c)
              if (!phrases.every((p) => h.includes(p))) return false
            }
            return true
          }
        : null
    const words_ = q.words.length ? q.words : q.phrases.flatMap((p) => words(p).filter((w) => w.term).map((w) => w.word))
    const useText = mode !== 'vector'
    const useVector = mode !== 'text' && model && vectors && vectors.header.count === index.size && (q.text || q.phrases.length)
    let text = { scores: new Map(), terms: new Set() }
    if (useText && words_.length) text = index.score(words_, q.prefix, allow)
    // A phrase of two or more words in the order of the query gives a bonus.
    if (words_.length > 1 && q.text) {
      const phrase = fold(q.text)
      for (const [c, o] of text.scores) if (haystack(c).includes(phrase)) o.score *= 1.5
    }
    const textRank = [...text.scores].sort((a, b) => b[1].score - a[1].score).map(([c, o]) => [c, o.score])
    let vectorRank = []
    if (useVector) {
      const all = cosines(vectors, model.encode([q.text, ...q.phrases].join(' ')), allow)
      const best = all[0]?.[1] ?? 0
      vectorRank = all.slice(0, VECTOR.top).filter(([, s]) => s >= VECTOR.min && s >= best * VECTOR.share)
    }
    // With no words (only filters), each section of the filtered pages is a hit, in page order.
    const browse = !words_.length && !q.text && allow && (projectSet || kindSet)
    let ranked
    if (browse) {
      const seen = new Set()
      ranked = index.chunks
        .map((ch, c) => [c, 1])
        .filter(([c]) => allow(c) && !seen.has(index.chunks[c].d) && seen.add(index.chunks[c].d))
    } else if (mode === 'text') ranked = textRank
    else if (mode === 'vector') ranked = vectorRank
    else {
      const fused = new Map()
      textRank.slice(0, 50).forEach(([c], r) => fused.set(c, (fused.get(c) ?? 0) + 1 / (RRF + r + 1)))
      vectorRank.forEach(([c], r) => fused.set(c, (fused.get(c) ?? 0) + 1 / (RRF + r + 1)))
      ranked = [...fused].sort((a, b) => b[1] - a[1])
    }
    const inText = new Set(textRank.map(([c]) => c))
    const inVector = new Map(vectorRank)
    const groups = new Map()
    for (const [c, s] of ranked) {
      const ch = index.chunks[c]
      let g = groups.get(ch.d)
      if (!g) {
        if (groups.size >= limit) continue
        const d = index.docs[ch.d]
        const p = index.projects[d.p] ?? {}
        groups.set(ch.d, (g = { doc: ch.d, title: d.t, kind: d.k, kindLabel: kindLabel(index, d.k), status: d.s, project: p.name, slug: p.slug, href: d.u, score: s, hits: [] }))
      }
      if (g.hits.length >= sections || g.hits.some((h) => h.anchor === ch.a && h.heading === ch.h)) continue
      g.hits.push({ chunk: c, heading: ch.h, anchor: ch.a, href: ch.a ? (index.part ? `${g.href}${index.part}${ch.a}` : `${g.href.split('#')[0]}#${ch.a}`) : g.href, text: ch.x, score: s, match: { text: inText.has(c), vector: inVector.has(c) }, cosine: inVector.get(c) ?? null })
    }
    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now()
    return {
      query: q,
      groups: [...groups.values()],
      terms: text.terms,
      counts: { text: textRank.length, vector: vectorRank.length },
      vector: Boolean(useVector),
      ms: t1 - t0,
      suggestions: suggest(index, q.open),
    }
  }

  // ---- snippets ----
  /** The text as parts [{ t, mark }]: a part is marked when its term is in `terms`. */
  function highlight(text, terms) {
    const out = []
    let at = 0
    const s = String(text)
    if (terms && terms.size)
      for (const w of words(s)) {
        if (!w.term || !terms.has(w.term) || w.start < at) continue
        if (w.start > at) out.push({ t: s.slice(at, w.start) })
        out.push({ t: s.slice(w.start, w.end), mark: true })
        at = w.end
      }
    if (at < s.length) out.push({ t: s.slice(at) })
    return out
  }

  /** A part of the text of about `size` characters, around the most marked words. */
  function snippet(text, terms, size = 170) {
    const s = String(text)
    if (s.length <= size) return highlight(s, terms)
    const hits = terms && terms.size ? words(s).filter((w) => w.term && terms.has(w.term)) : []
    let from = 0
    if (hits.length) {
      let best = 0
      let count = 0
      for (let i = 0, j = 0; i < hits.length; i++) {
        while (hits[i].end - hits[j].start > size * 0.8) j++
        if (i - j + 1 > count) {
          count = i - j + 1
          best = j
        }
      }
      from = Math.max(0, hits[best].start - Math.round(size * 0.2))
    }
    let to = Math.min(s.length, from + size)
    from = Math.max(0, Math.min(from, to - size))
    if (from > 0) from = s.indexOf(' ', from) + 1 || from
    if (to < s.length) to = s.lastIndexOf(' ', to) > from ? s.lastIndexOf(' ', to) : to
    const parts = highlight(s.slice(from, to), terms)
    if (from > 0) parts.unshift({ t: '…' })
    if (to < s.length) parts.push({ t: '…' })
    return parts
  }

  globalThis.WorkbenchSearch = {
    quantize,
    pack,
    unpack,
    bertNormalize,
    bertWords,
    createModel,
    words,
    stem,
    porter,
    distance,
    createIndex,
    parseQuery,
    suggest,
    search,
    highlight,
    snippet,
    VECTOR,
  }
})()
