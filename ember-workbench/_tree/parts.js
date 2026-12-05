// parts.js: the page side of the comments of the Workbench app (docs/prd/2026-12-05-kb-desktop-
// comments, FR-6, FR-7 and NFR-4). `workbench-tree bundle` puts it last in each page of the bundle.
//
// It runs only in a frame of the viewer (?kb=1). A part is an element with an id that a comment can
// name: a section, a card, a figure, a row. The viewer (app.js) owns the comments and calls Claude;
// this file finds the parts, tells where they are, and turns a click into a pick:
//   from the viewer  {skillsawKb: 1, comment: true|false}  comment mode: each part is a tab stop with
//                                                           an outline, and a click or Enter picks it
//                    {skillsawKb: 1, tools: true|false}    a Comment button beside the # of each part
//                    {skillsawKb: 1, ask: ["FR-4", …]}     the parts to follow: their boxes come back
//                                                           now and after each scroll, resize or toggle
//                    {skillsawKb: 1, flash: "FR-4"}        mark a part for a moment
//   to the viewer    {type: "pick", id, parents, box, text, detail}
//                    {type: "boxes", boxes: {id: {x, y, w, h} | null}}
//                    {type: "palette"}  ⌘K or / in the page;  {type: "exit"}  Escape in comment mode
// A box is in the coordinates of the frame. A message counts only from the parent window, and from
// the origin of the page when that origin is not opaque. The page keeps no data.
;(() => {
  const query = new URLSearchParams(location.search)
  if (query.get('kb') !== '1' || window.parent === window) return
  const root = document.documentElement
  const opaque = location.origin === 'null' || location.protocol === 'file:'
  const tell = (msg) => parent.postMessage(Object.assign({ skillsawKb: 1 }, msg), opaque ? '*' : location.origin)
  const PART = [
    'section[id]',
    'article[id]',
    'details[id]',
    'figure[id]',
    'tr[id]',
    'li[id]',
    '.kb-row[id]',
    '[data-part][id]',
  ].join(', ')
  const HEADS = 'section[id] > h2, article[id] > h3, details[id] > summary'
  const ICON =
    '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>'

  let comment = false
  let tools = false
  const whenReady = (fn) =>
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', fn, { once: true }) : fn()
  let asked = []
  const scope = () => document.querySelector('main') || document.body
  const clean = (text, n) => {
    const t = String(text || '').replace(/\s+/g, ' ').trim()
    return t.length > n ? t.slice(0, n - 1) + '…' : t
  }
  const partOf = (el) => {
    const p = el && el.closest ? el.closest(PART) : null
    return p && scope().contains(p) && p !== scope() ? p : null
  }
  const shown = (el) => el.getClientRects().length > 0 && !el.closest('[hidden]')
  const parts = () => [...scope().querySelectorAll(PART)].filter((el) => el.id && shown(el))

  // The words of a part: its heading, else the start of its text. The # and Comment buttons are not words.
  function nameOf(el) {
    const head = el.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > summary, :scope > header h2, :scope > header h3, :scope > td')
    const from = head || el
    const copy = from.cloneNode(true)
    for (const x of copy.querySelectorAll('.sk-part-link, .wb-part-comment, script, style, svg')) x.remove()
    return clean(copy.textContent, 120) || el.id
  }

  const boxOf = (el) => {
    if (!el || !shown(el)) return null
    const r = el.getBoundingClientRect()
    if (!r.width && !r.height) return null
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }
  }

  function pick(el) {
    const parents = []
    for (let p = partOf(el.parentElement); p; p = partOf(p.parentElement)) parents.push(p.id)
    tell({ type: 'pick', id: el.id, parents, box: boxOf(el), text: nameOf(el), detail: clean(el.textContent, 400) })
  }

  // ---------- the boxes of the parts the viewer follows (FR-7) ----------
  let frame = 0
  function boxes() {
    frame = 0
    if (!asked.length) return
    const out = {}
    for (const id of asked) out[id] = boxOf(document.getElementById(id))
    tell({ type: 'boxes', boxes: out })
  }
  const soon = () => {
    if (!frame && asked.length) frame = requestAnimationFrame(boxes)
  }
  addEventListener('scroll', soon, { passive: true, capture: true })
  addEventListener('resize', soon)
  document.addEventListener('toggle', soon, true)
  addEventListener('hashchange', soon)
  if ('ResizeObserver' in window) {
    const watch = () => new ResizeObserver(soon).observe(document.body)
    document.body ? watch() : document.addEventListener('DOMContentLoaded', watch)
  }

  // ---------- comment mode (FR-6, NFR-4) ----------
  function setMode(on) {
    comment = on
    root.toggleAttribute('data-wb-comment', on)
    for (const el of scope().querySelectorAll('[data-wb-tab]')) {
      el.removeAttribute('tabindex')
      el.removeAttribute('data-wb-tab')
    }
    if (!on) return
    for (const el of parts()) {
      if (el.hasAttribute('tabindex')) continue
      el.setAttribute('tabindex', '0')
      el.setAttribute('data-wb-tab', '')
    }
  }

  // In comment mode a click anywhere in a part picks the part and does nothing else: no link opens.
  // The listener is on the window in the capture phase, so it runs before the click handler of base.js.
  addEventListener(
    'click',
    (e) => {
      if (e.button !== 0) return
      const btn = e.target.closest && e.target.closest('.wb-part-comment')
      if (btn) {
        e.preventDefault()
        e.stopPropagation()
        const el = document.getElementById(btn.dataset.part)
        if (el) pick(el)
        return
      }
      if (!comment) return
      const el = partOf(e.target)
      if (!el) return
      e.preventDefault()
      e.stopPropagation()
      pick(el)
    },
    true,
  )

  addEventListener(
    'keydown',
    (e) => {
      const typing = e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        tell({ type: 'palette' })
      } else if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !typing) {
        e.preventDefault()
        tell({ type: 'palette' })
      } else if (comment && e.key === 'Escape') {
        tell({ type: 'exit' })
      } else if (comment && e.key === 'Enter' && e.target.matches && e.target.matches(PART) && e.target.id) {
        e.preventDefault()
        pick(e.target)
      }
    },
    true,
  )

  // ---------- the Comment button of each part (FR-6, FR-10: only when the viewer can comment) ----------
  function setTools(on) {
    tools = on
    for (const b of document.querySelectorAll('.wb-part-comment')) b.remove()
    if (!on) return
    for (const h of scope().querySelectorAll(HEADS)) {
      const el = h.parentElement
      if (!el.id) continue
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'wb-part-comment'
      b.dataset.part = el.id
      b.dataset.md = 'skip'
      b.innerHTML = ICON
      b.setAttribute('aria-label', 'Comment on ' + nameOf(el))
      b.title = 'Comment'
      const link = h.querySelector(':scope > .sk-part-link')
      link ? link.after(b) : h.append(b)
    }
  }

  function flash(id) {
    const el = document.getElementById(id)
    if (!el) return
    el.classList.remove('wb-flash')
    void el.offsetWidth
    el.classList.add('wb-flash')
    setTimeout(() => el.classList.remove('wb-flash'), 1600)
  }

  // ---------- the styles: the page has its own livery, so they use its tokens ----------
  const style = document.createElement('style')
  style.textContent = [
    ':root[data-wb-comment] main :is(' + PART + '){cursor:copy;outline:1px dashed var(--accent-strong,var(--accent,#c2410c));outline-offset:2px}',
    ':root[data-wb-comment] main :is(' + PART + '):is(:hover,:focus-visible){outline:2px solid var(--accent-strong,var(--accent,#c2410c));outline-offset:2px}',
    ':root[data-wb-comment] main :is(' + PART + ') :is(' + PART + '):hover{outline-width:2px}',
    ':root[data-wb-comment] main :is(' + PART + '):has(:is(' + PART + '):hover){outline-width:1px;outline-style:dashed}',
    '.wb-part-comment{display:inline-flex;align-items:center;justify-content:center;width:1.6em;height:1.6em;margin-left:.2em;padding:0;vertical-align:middle;border:0;border-radius:var(--radius-sm,6px);background:none;color:var(--accent-strong,var(--accent,#c2410c));font:inherit;font-size:.7em;cursor:pointer;opacity:0;transition:opacity .15s}',
    ':is(h2,h3,summary):hover>.wb-part-comment,.wb-part-comment:focus-visible{opacity:1}',
    '.wb-part-comment:hover{background:var(--accent-soft,rgba(194,65,12,.12))}',
    '.wb-part-comment:focus-visible{outline:2px solid var(--accent-strong,var(--accent,#c2410c));outline-offset:1px}',
    '@media (hover:none){.wb-part-comment{opacity:.6}}',
    '.wb-flash{animation:wb-flash 1.6s ease-out}',
    '@keyframes wb-flash{0%,40%{box-shadow:0 0 0 3px var(--accent-strong,var(--accent,#c2410c))}100%{box-shadow:0 0 0 3px transparent}}',
    '@media (prefers-reduced-motion:reduce){.wb-flash{animation:none;box-shadow:0 0 0 3px var(--accent-strong,var(--accent,#c2410c))}}',
    '@media print{.wb-part-comment{display:none}}',
  ].join('\n')
  document.head.append(style)

  addEventListener('message', (e) => {
    if (e.source !== parent || (!opaque && e.origin !== location.origin)) return
    const d = e.data
    if (!d || typeof d !== 'object' || d.skillsawKb !== 1) return
    // The share links of the page come on DOMContentLoaded: the Comment buttons go after them.
    if (typeof d.comment === 'boolean' && d.comment !== comment) whenReady(() => setMode(d.comment))
    if (typeof d.tools === 'boolean' && d.tools !== tools) whenReady(() => setTools(d.tools))
    if (Array.isArray(d.ask)) {
      asked = d.ask.filter((x) => typeof x === 'string' && x).slice(0, 256)
      boxes()
    }
    if (typeof d.flash === 'string') flash(d.flash)
  })

  // The viewer may have sent its state before this script ran: ask for it again.
  tell({ type: 'parts' })
})()
