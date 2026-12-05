// The search palette of the Workbench knowledge base. ⌘K (Ctrl+K) or / opens it.
//
// It searches the text of each section of each page (search/index.json) with full text search, and
// with vector search when the model (search/model.bin) and the section vectors (search/vectors.bin)
// are loaded. The hybrid mode joins the two lists. The engine is search-core.js; workbench-tree.mjs
// puts both scripts into the page, after base.js of skillsaw, and window.WB_SEARCH gives the URLs.
// With no search files (a page that is opened from the disk), it searches the titles of the pages.
;(() => {
  const S = window.WorkbenchSearch
  const conf = window.WB_SEARCH || null
  if (!S) return
  const MODES = [
    ['hybrid', 'Hybrid', 'Full text and vector search, joined'],
    ['text', 'Full text', 'The words of the query, in the text of the pages'],
    ['vector', 'Vector', 'The meaning of the query, in the vectors of the sections'],
  ]
  const RECENT = 'wb-search-recent'
  const MODE = 'wb-search-mode'
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '')
  // With the data saver of the browser on, the vector model (8 MB) loads only when the user picks a mode.
  const saveData = Boolean(navigator.connection && navigator.connection.saveData)
  const store = {
    get(key, fallback) {
      try {
        const v = localStorage.getItem(key)
        return v === null ? fallback : JSON.parse(v)
      } catch (e) {
        return fallback
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value))
      } catch (e) {}
    },
  }

  let engine = null
  let titlesOnly = false
  let loading = null
  let model = { state: 'idle', done: 0, total: 0 }
  let mode = MODES.some((m) => m[0] === store.get(MODE)) ? store.get(MODE) : 'hybrid'
  let items = []
  let active = -1
  let last = null
  let dialog, input, list, status, trigger, modeButtons

  const make = (tag, cls, text) => {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    if (text !== undefined && text !== null) el.textContent = text
    return el
  }
  const svgIcon = (d) => {
    const ns = 'http://www.w3.org/2000/svg'
    const svg = document.createElementNS(ns, 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    svg.setAttribute('class', 'wbp-icon')
    const path = document.createElementNS(ns, 'path')
    path.setAttribute('d', d)
    svg.append(path)
    return svg
  }
  const SEARCH_ICON = 'M10.5 4a6.5 6.5 0 1 0 4.03 11.6l4.43 4.43 1.06-1.06-4.43-4.43A6.5 6.5 0 0 0 10.5 4Zm0 1.5a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z'
  const number = (n) => n.toLocaleString('en-US')
  const mb = (n) => `${(n / 1e6).toFixed(1)} MB`

  // ---- the data ----

  /** The index of the titles in the side column, for a page with no search files. */
  function titleIndex() {
    let nav = { groups: [] }
    try {
      nav = JSON.parse(document.querySelector('script.sk-nav').textContent)
    } catch (e) {}
    const projects = []
    const docs = []
    const chunks = []
    const kinds = {}
    const seen = new Set()
    for (const g of nav.groups || []) {
      const p = projects.length
      projects.push({ slug: g.slug || '', name: g.title, href: g.tool ? '#' + g.tool : '' })
      for (const root of g.projects || [])
        for (const d of root.docs || []) {
          if (seen.has(d.key)) continue
          seen.add(d.key)
          const kind = String(d.key).split('/')[1] || ''
          kinds[kind] = d.label
          chunks.push({ d: docs.length, h: '', a: '', x: d.title })
          docs.push({ p, k: kind, t: d.title, s: '', u: d.href })
        }
    }
    return { projects, kinds, docs, chunks }
  }

  /** Loads the index once: search/index.json, else the titles of the side column. */
  function loadIndex() {
    if (loading) return loading
    loading = (async () => {
      if (conf && conf.index) {
        try {
          const r = await fetch(conf.index)
          if (!r.ok) throw new Error(`HTTP ${r.status}`)
          engine = { index: S.createIndex(await r.json()) }
          return
        } catch (e) {}
      }
      titlesOnly = true
      engine = { index: S.createIndex(titleIndex()) }
    })().then(() => {
      if (dialog && dialog.open) render()
      if (mode !== 'text' && !saveData) loadModel()
    })
    return loading
  }

  /** The bytes of a file, with the progress in model.done (for the status line). */
  async function bytes(url, count) {
    const r = await fetch(url)
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    if (!r.body || !r.body.getReader) {
      const b = new Uint8Array(await r.arrayBuffer())
      if (count) model.done += b.length
      return b
    }
    const reader = r.body.getReader()
    const parts = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      size += value.length
      if (count) {
        model.done += value.length
        progress()
      }
    }
    const out = new Uint8Array(size)
    let at = 0
    for (const p of parts) {
      out.set(p, at)
      at += p.length
    }
    return out
  }

  let progressFrame = 0
  function progress() {
    if (progressFrame) return
    progressFrame = requestAnimationFrame(() => {
      progressFrame = 0
      showStatus()
    })
  }

  /** Loads the model and the vectors once, for the hybrid and the vector modes. */
  async function loadModel() {
    if (!engine || titlesOnly || !conf || !conf.model || !conf.vectors || model.state !== 'idle') return
    model = { state: 'loading', done: 0, total: conf.modelBytes || 0 }
    showStatus()
    try {
      const [m, v] = await Promise.all([bytes(conf.model, true), bytes(conf.vectors, false)])
      const vectors = S.unpack(v)
      const table = S.createModel(S.unpack(m))
      if (vectors.header.count !== engine.index.size || vectors.header.model !== table.header.sha256) throw new Error('the vectors are not for this index')
      engine.model = table
      engine.vectors = vectors
      model.state = 'ready'
    } catch (e) {
      model.state = 'error'
      model.error = e.message
    }
    if (dialog && dialog.open) render()
  }

  // ---- the commands ----

  function themeButton() {
    return document.querySelector('.sk-tools .theme-toggle')
  }

  /** The commands of the empty palette and of a query that names them. */
  function commands() {
    const out = []
    const index = engine ? engine.index : { projects: [] }
    // In the bundle viewer (conf.viewer), the routes are pages of the viewer, not panes of this page.
    const viewer = Boolean(conf && conf.viewer)
    out.push({ group: 'Go to', label: viewer ? 'Overview' : 'All tools', sub: viewer ? 'All the tools' : 'The first pane', href: viewer ? '#' : '#tools', icon: '⌂' })
    for (const p of index.projects) if (p.href && (viewer || document.getElementById(p.href.slice(1)))) out.push({ group: 'Go to', label: p.name, sub: viewer ? 'Knowledge base' : 'Tool', href: p.href, logo: p.slug })
    if (viewer || document.getElementById('whats-new')) out.push({ group: 'Go to', label: "What's new", sub: 'The changes of the last 30 days', href: '#whats-new', icon: '✦' })
    const theme = themeButton()
    if (theme) {
      const dark = /Light/.test(theme.textContent || '')
      out.push({ group: 'Actions', label: dark ? 'Switch to light mode' : 'Switch to dark mode', sub: 'Theme', icon: dark ? '☀' : '☾', words: 'theme dark light mode', run: () => theme.click() })
    }
    return out
  }

  /** True when each word of the query starts a word of the text. */
  function names(text, query) {
    const words = String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    const q = String(query).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    return q.length > 0 && q.every((w) => words.some((x) => x.startsWith(w)))
  }

  // ---- the list ----

  function clear() {
    list.replaceChildren()
    items = []
    active = -1
  }

  function group(label, id) {
    const g = make('div', 'wbp-group')
    g.setAttribute('role', 'group')
    const head = make('div', 'wbp-group-head', label)
    head.id = id
    head.setAttribute('aria-hidden', 'true')
    g.setAttribute('aria-labelledby', id)
    g.append(head)
    list.append(g)
    return g
  }

  /** One row: a link for a page or a section, or a button-like row for a command. */
  function row(parent, opts) {
    const el = make(opts.href ? 'a' : 'div', `wbp-item${opts.cls ? ' ' + opts.cls : ''}`)
    el.id = `wbp-i-${items.length}`
    el.setAttribute('role', 'option')
    el.setAttribute('aria-selected', 'false')
    el.tabIndex = -1
    if (opts.href) el.href = opts.href
    const lead = make('span', 'wbp-lead')
    lead.setAttribute('aria-hidden', 'true')
    if (opts.logo) {
      const logo = make('span', 'wb-logo')
      logo.dataset.project = opts.logo
      lead.append(logo)
    } else lead.textContent = opts.icon || '§'
    const main = make('span', 'wbp-main')
    const title = make('span', 'wbp-title')
    fillParts(title, opts.title)
    main.append(title)
    if (opts.text) {
      const text = make('span', 'wbp-text')
      fillParts(text, opts.text)
      main.append(text)
    }
    el.append(lead, main)
    if (opts.tags && opts.tags.length) {
      const why = make('span', 'wbp-why')
      for (const [cls, label, tip] of opts.tags) {
        const t = make('span', `wbp-tag ${cls}`, label)
        if (tip) t.title = tip
        why.append(t)
      }
      el.append(why)
    }
    const item = { el, href: opts.href, run: opts.run, recent: opts.recent }
    el.addEventListener('mousemove', () => select(items.indexOf(item), false))
    el.addEventListener('click', (e) => {
      if (opts.href && (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1)) return remember(item)
      e.preventDefault()
      pick(item, false)
    })
    items.push(item)
    parent.append(el)
    return el
  }

  /** Text parts [{ t, mark }], or a plain string, as text with <mark> elements. */
  function fillParts(el, parts) {
    if (typeof parts === 'string') return (el.textContent = parts)
    for (const p of parts) el.append(p.mark ? make('mark', '', p.t) : document.createTextNode(p.t))
  }

  function select(i, scroll = true) {
    if (!items.length) return
    if (active >= 0 && items[active]) items[active].el.setAttribute('aria-selected', 'false')
    active = (i + items.length) % items.length
    const el = items[active].el
    el.setAttribute('aria-selected', 'true')
    input.setAttribute('aria-activedescendant', el.id)
    if (scroll) el.scrollIntoView({ block: 'nearest' })
  }

  function remember(item) {
    if (!item.recent) return
    const recent = store.get(RECENT, []).filter((r) => r && r.href !== item.recent.href)
    recent.unshift(item.recent)
    store.set(RECENT, recent.slice(0, 6))
  }

  function pick(item, newTab) {
    if (!item) return
    if (item.complete !== undefined) {
      input.value = item.complete
      input.focus()
      return render()
    }
    if (item.run) {
      item.run()
      return render()
    }
    remember(item)
    if (newTab) return void window.open(item.href, '_blank', 'noopener')
    close()
    location.href = item.href
  }

  /** The empty palette: the recent pages, the tools and the actions. */
  function home() {
    // Only http(s), #pane and relative links: never a javascript: URL from a changed localStorage.
    const recent = store.get(RECENT, []).filter((r) => r && typeof r.href === 'string' && typeof r.title === 'string' && (/^https?:\/\//i.test(r.href) || !/^[a-z][a-z0-9+.-]*:/i.test(r.href.trim())))
    if (recent.length) {
      const g = group('Recent', 'wbp-g-recent')
      for (const r of recent) row(g, { href: r.href, title: r.title, text: r.sub, icon: '↺', recent: r })
    }
    let g = null
    let name = ''
    for (const c of commands()) {
      if (c.group !== name) {
        name = c.group
        g = group(c.group, `wbp-g-${c.group.replace(/\W+/g, '')}`)
      }
      row(g, { href: c.href, title: c.label, text: c.sub, icon: c.icon, logo: c.logo, run: c.run })
    }
    if (items.length) select(0, false)
  }

  /** The palette for a query: the suggestions of a filter, the commands, then the pages. */
  function results(q) {
    const searchMode = titlesOnly ? 'text' : mode === 'vector' && model.state !== 'ready' ? 'wait' : mode
    if (searchMode === 'wait') return { groups: [], wait: true }
    const r = S.search(engine, q, { mode: searchMode, limit: 15, sections: 3 })
    if (r.suggestions.length) {
      const g = group(r.query.open.mark === '@' ? 'Filter by tool' : 'Filter by kind of page', 'wbp-g-filter')
      const before = q.slice(0, q.length - r.query.open.name.length - 1)
      for (const s of r.suggestions.slice(0, 8)) {
        const el = row(g, { title: `${s.mark}${s.value}`, text: s.label, icon: s.mark })
        el.classList.add('wbp-filter')
        items[items.length - 1].complete = `${before}${s.mark}${s.value} `
      }
    }
    if (!r.query.open && r.query.text) {
      const hits = commands().filter((c) => names(`${c.label} ${c.words || ''}`, r.query.text)).slice(0, 3)
      if (hits.length) {
        const g = group('Go to', 'wbp-g-cmd')
        for (const c of hits) row(g, { href: c.href, title: c.label, text: c.sub, icon: c.icon, logo: c.logo, run: c.run })
      }
    }
    r.groups.forEach((d) => {
      const g = make('div', 'wbp-group wbp-page')
      g.setAttribute('role', 'group')
      g.setAttribute('aria-label', `${d.kindLabel}: ${d.title}`)
      const head = make('div', 'wbp-page-head')
      head.setAttribute('aria-hidden', 'true')
      const kind = make('span', 'wbp-kind', d.kindLabel)
      kind.dataset.kind = d.kind
      const title = make('span', 'wbp-page-title')
      fillParts(title, S.highlight(d.title, r.terms))
      head.append(kind, title)
      if (d.project) {
        const p = make('span', 'wbp-project')
        if (d.slug) {
          const logo = make('span', 'wb-logo')
          logo.dataset.project = d.slug
          p.append(logo)
        }
        p.append(document.createTextNode(d.project))
        head.append(p)
      }
      g.append(head)
      for (const h of d.hits) {
        const tags = []
        if (searchMode === 'hybrid' || searchMode === 'vector') {
          if (h.match.text) tags.push(['is-text', 'Text', 'The words of the query are in this section'])
          if (h.match.vector) tags.push(['is-vector', `≈ ${h.cosine.toFixed(2)}`, 'The meaning is near the query (cosine similarity)'])
        }
        row(g, {
          href: h.href,
          title: h.heading ? S.highlight(h.heading, r.terms) : titlesOnly ? d.project || d.kindLabel : 'Top of the page',
          text: titlesOnly ? '' : S.snippet(h.text, r.terms, 150),
          icon: h.anchor ? '#' : '¶',
          tags,
          recent: { href: h.href, title: h.heading ? `${d.title} › ${h.heading}` : d.title, sub: `${d.kindLabel} · ${d.project || ''}` },
        })
      }
      list.append(g)
    })
    if (items.length) select(0, false)
    return r
  }

  function render() {
    if (!dialog) return
    clear()
    input.removeAttribute('aria-activedescendant')
    const q = input.value
    if (!engine) {
      showStatus()
      return
    }
    last = q.trim() ? results(q) : (home(), null)
    if (q.trim() && !items.length) {
      const empty = make('div', 'wbp-empty')
      if (last && last.wait) empty.textContent = 'The vector model is loading. The results show when it is ready.'
      else if (last && last.query.projects.some((f) => !f.ids.length)) empty.textContent = 'No tool has that name.'
      else if (last && last.query.kinds.some((f) => !f.ids.length)) empty.textContent = 'No kind of page has that name.'
      else empty.textContent = mode === 'vector' ? 'No section is near enough in meaning. Try Hybrid or Full text.' : 'No results. Try other words, or the Vector mode.'
      list.append(empty)
    }
    list.scrollTop = 0
    showStatus()
  }

  function showStatus() {
    if (!status) return
    const parts = []
    if (!engine) parts.push('Loading the index…')
    else if (titlesOnly) parts.push(`Titles only: ${number(engine.index.size)} pages. The full text index did not load.`)
    else if (last && !last.wait) {
      const pages = last.groups.length
      parts.push(`${number(pages)} ${pages === 1 ? 'page' : 'pages'} · ${last.ms < 1 ? '<1' : Math.round(last.ms)} ms`)
    } else parts.push(`${number(engine.index.size)} sections in ${number(engine.index.docs.length)} pages`)
    if (!titlesOnly && mode !== 'text') {
      if (model.state === 'loading') parts.push(`Vector model ${model.total ? Math.min(99, Math.floor((model.done / model.total) * 100)) + '%' : mb(model.done)}`)
      else if (model.state === 'error') parts.push('Vector search is off: the model did not load')
      else if (model.state === 'idle' && conf && conf.model) parts.push(`Data saver is on: click ${mode === 'vector' ? 'Vector' : 'Hybrid'} to load the vector model (${mb(conf.modelBytes || 0)})`)
    }
    status.textContent = parts.join(' · ')
    for (const b of modeButtons || []) b.disabled = titlesOnly && b.dataset.mode !== 'text'
  }

  function setMode(next) {
    mode = next
    store.set(MODE, next)
    for (const b of modeButtons) b.setAttribute('aria-checked', String(b.dataset.mode === next))
    if (next !== 'text') loadModel()
    render()
  }

  // ---- the dialog ----

  function build() {
    dialog = make('dialog', 'wbp')
    dialog.setAttribute('aria-label', 'Search the knowledge base')
    const box = make('div', 'wbp-box')
    const bar = make('div', 'wbp-bar')
    input = make('input', 'wbp-input')
    input.type = 'text'
    input.placeholder = 'Search the plans, PRDs and ADRs'
    input.autocomplete = 'off'
    input.spellcheck = false
    input.setAttribute('role', 'combobox')
    input.setAttribute('aria-label', 'Search the knowledge base')
    input.setAttribute('aria-expanded', 'true')
    input.setAttribute('aria-controls', 'wbp-list')
    input.setAttribute('aria-autocomplete', 'list')
    input.setAttribute('enterkeyhint', 'go')
    const esc = make('button', 'wbp-esc', 'Esc')
    esc.type = 'button'
    esc.setAttribute('aria-label', 'Close the search')
    esc.addEventListener('click', close)
    bar.append(svgIcon(SEARCH_ICON), input, esc)
    list = make('div', 'wbp-list')
    list.id = 'wbp-list'
    list.setAttribute('role', 'listbox')
    list.setAttribute('aria-label', 'Results')
    const foot = make('div', 'wbp-foot')
    const modes = make('div', 'wbp-modes')
    modes.setAttribute('role', 'radiogroup')
    modes.setAttribute('aria-label', 'Search mode')
    modeButtons = MODES.map(([key, label, tip]) => {
      const b = make('button', 'wbp-mode', label)
      b.type = 'button'
      b.dataset.mode = key
      b.title = tip
      b.setAttribute('role', 'radio')
      b.setAttribute('aria-checked', String(key === mode))
      b.addEventListener('click', () => {
        setMode(key)
        input.focus()
      })
      modes.append(b)
      return b
    })
    status = make('span', 'wbp-status')
    status.setAttribute('aria-live', 'polite')
    const keys = make('span', 'wbp-keys')
    keys.setAttribute('aria-hidden', 'true')
    for (const [k, label] of [['↑↓', 'move'], ['↵', 'open'], ['@', 'tool'], ['#', 'kind']]) {
      keys.append(make('kbd', '', k), document.createTextNode(` ${label} `))
    }
    foot.append(modes, status, keys)
    box.append(bar, list, foot)
    dialog.append(box)
    document.body.append(dialog)

    input.addEventListener('input', render)
    input.addEventListener('keydown', (e) => {
      const down = e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')
      const up = e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')
      if (down || up) {
        e.preventDefault()
        select(active + (down ? 1 : -1))
      } else if (e.key === 'Enter') {
        e.preventDefault()
        pick(items[active], e.metaKey || e.ctrlKey)
      } else if (e.key === 'Tab' && !e.shiftKey && items[active] && items[active].complete !== undefined) {
        e.preventDefault()
        pick(items[active], false)
      }
    })
    // Esc clears the query first, then closes.
    dialog.addEventListener('cancel', (e) => {
      if (input.value) {
        e.preventDefault()
        input.value = ''
        render()
      }
    })
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('wbp-lock')
      if (trigger) trigger.focus({ preventScroll: true })
    })
    // A click on the backdrop closes the palette.
    dialog.addEventListener('mousedown', (e) => {
      if (e.target === dialog) close()
    })
  }

  function open(text) {
    if (!dialog) build()
    if (dialog.open) return input.focus()
    loadIndex()
    if (typeof text === 'string') input.value = text
    document.documentElement.classList.add('wbp-lock')
    dialog.showModal()
    input.focus()
    input.select()
    render()
  }

  function close() {
    if (dialog && dialog.open) dialog.close()
  }

  // ---- the top bar ----

  /** The search button of the top bar, in place of the title filter of base.js. */
  function addTrigger() {
    const tools = document.querySelector('.sk-top .sk-tools')
    if (!tools) return
    const old = tools.querySelector('input[type="search"]')
    trigger = make('button', 'wbp-trigger')
    trigger.type = 'button'
    trigger.setAttribute('aria-label', 'Search the knowledge base')
    trigger.setAttribute('aria-keyshortcuts', mac ? 'Meta+K /' : 'Control+K /')
    trigger.setAttribute('aria-haspopup', 'dialog')
    const label = make('span', 'wbp-trigger-label', 'Search')
    const key = make('kbd', 'wbp-trigger-key', mac ? '⌘K' : 'Ctrl K')
    trigger.append(svgIcon(SEARCH_ICON), label, key)
    trigger.addEventListener('click', () => open())
    // Get the index when the pointer is on the button, so the first search is fast.
    trigger.addEventListener('pointerenter', loadIndex, { once: true })
    trigger.addEventListener('focus', loadIndex, { once: true })
    if (old) old.replaceWith(trigger)
    else tools.prepend(trigger)
  }

  const typing = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))

  function start() {
    addTrigger()
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (dialog && dialog.open) close()
        else open()
      } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing(e.target) && !(dialog && dialog.open)) {
        e.preventDefault()
        open()
      }
    })
    // ?q=words opens the palette with a query, so a search can have a link.
    const q = new URLSearchParams(location.search).get('q')
    if (q) open(q)
  }

  window.WorkbenchPalette = { open, close, loadIndex, get engine() { return engine }, get model() { return model } }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
