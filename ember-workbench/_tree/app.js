// app.js: the app layer of the Ember Workbench knowledge base bundle (docs/prd/2026-12-05-kb-desktop-
// comments). `workbench-tree bundle` puts it last in the viewer page, after viewer.js and palette.js.
//
// It adds four controls to the top bar of the viewer, made of Joinery parts (joinery-parts.css):
//   Comment              comment mode: a click on a part of the page opens the composer of Claude
//   Open in app ▾        install or open the desktop app, or copy the claude.ai link of this page
//   Open in Claude Code ▾ a session that works the comments of this page: on the web, or a copied
//                        link for the CLI or the desktop app, or a command
//   App settings         who is signed in, the shortcut and the menu bar item, the comments
// Each capability of Claude can be absent (FR-10). In a plain browser the page is the viewer of
// today with the two link menus. The page keeps no name, no id and no token (FR-5, NFR-1).
//
// The comments: Claude draws each pin, card and composer; this file names the places. A place is an
// anchor `<project>/<kind>/<page>#<part>`, such as skillsaw/prd/2026-12-04-kb-bundle#FR-4, and the
// overview is workbench/tree#<pane>. The parts are in the frame of the page: parts.js there tells
// where each part is (`boxes`) and which part was clicked (`pick`).
;(() => {
  const source = document.getElementById('sk-viewer')
  let data
  try {
    data = JSON.parse(source ? source.textContent : '')
  } catch (e) {
    return
  }
  const wb = data.workbench || {}
  const root = document.documentElement
  const opaque = location.origin === 'null' || location.protocol === 'file:'
  const HOME = wb.home || 'joegaudet/joegaudet.github.io'
  const ARTIFACT = /^https:\/\/claude\.ai\/[^\s"'<>#]+$/.test(String(wb.artifact || '').replace(/#.*$/, ''))
    ? String(wb.artifact).replace(/#.*$/, '')
    : ''
  const SKILL = '/kb-comments'
  const SHORTCUT = 'Alt+Shift+K'
  /** Always the same options: other options rebuild the window and load the page again. */
  const WINDOW = { width: 1280, height: 860, minWidth: 720, minHeight: 480 }
  const inClaude = !!(window.claude && typeof window.claude.use === 'function')

  const make = (tag, cls, text) => {
    const el = document.createElement(tag)
    if (cls) el.className = cls
    if (text) el.textContent = text
    return el
  }
  // The icons: fixed markup of this file, never data.
  const ICONS = {
    comment: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    app: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M8 21h8M12 18v3"/>',
    code: '<path d="m7 8-4 4 4 4M17 8l4 4-4 4M14 4l-4 16"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="M18 6 6 18M6 6l12 12"/>',
  }
  const icon = (name) => {
    const s = make('span', 'wb-icon')
    s.setAttribute('aria-hidden', 'true')
    s.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
      ICONS[name] +
      '</svg>'
    return s
  }
  const decode = (text) => {
    try {
      return decodeURIComponent(text)
    } catch (e) {
      return text
    }
  }
  const bytes = (text) => new TextEncoder().encode(text).length
  /** The text cut to n bytes as UTF-8, with … when it is cut. */
  const cut = (text, n) => {
    text = String(text || '').replace(/\s+/g, ' ').trim()
    if (bytes(text) <= n) return text
    let t = text
    while (t && bytes(t + '…') > n) t = t.slice(0, -1)
    return t + '…'
  }

  // ---------- the pages, the routes and the anchors ----------
  const groupOf = (slug) => data.groups.find((g) => g.id === slug) || null
  const OVERVIEW = { key: wb.overview || 'workbench/tree', link: '', path: data.overview, title: data.title, overview: true }
  const docs = []
  for (const g of data.groups) for (const p of g.projects) for (const d of p.docs) docs.push(Object.assign({}, d, { group: g }))
  const indexes = data.indexes.map((i) => Object.assign({ index: true, group: groupOf(i.key.split('/')[0]) }, i))
  const pages = docs.concat(indexes)
  const byKey = new Map(pages.map((p) => [p.key, p]))
  byKey.set(OVERVIEW.key, OVERVIEW)
  const anchors = new Set(['whats-new'].concat(data.anchors || []))
  for (const g of data.groups) {
    anchors.add('group-' + (g.id || 'not-placed'))
    for (const p of g.projects) anchors.add(p.pane)
  }

  /** The route of a hash, as viewer.js reads it: the page with the longest link, and the part. */
  function parse(hash) {
    const h = decode(String(hash || '').replace(/^#/, ''))
    if (!h) return { page: OVERVIEW, part: '' }
    let best = null
    for (const p of pages) if ((h === p.link || h.startsWith(p.link + '--')) && (!best || p.link.length > best.link.length)) best = p
    if (best) return { page: best, part: h.slice(best.link.length + 2) }
    return { page: OVERVIEW, part: anchors.has(h) ? h : '' }
  }
  /** The hash of a page and a part. A part of the overview that the viewer does not know has no hash. */
  const routeOf = (page, part) =>
    page.overview ? (part && anchors.has(part) ? '#' + part : '') : '#' + page.link + (part ? '--' + part : '')
  const anchorOf = (page, part) => page.key + (part ? '#' + part : '')
  function parseAnchor(anchor) {
    if (typeof anchor !== 'string') return null
    const at = anchor.indexOf('#')
    const page = byKey.get(at === -1 ? anchor : anchor.slice(0, at))
    return page ? { page, part: at === -1 ? '' : anchor.slice(at + 1) } : null
  }
  const full = (path) => (path.endsWith('/') ? path + 'index.html' : path)
  function pageAt(path) {
    path = full(decode(path))
    let best = null
    for (const p of pages.concat(OVERVIEW))
      if (p.path && (path === full(p.path) || path.endsWith('/' + p.path)) && (!best || p.path.length > best.path.length)) best = p
    return best
  }
  /** The words of the place, for the thread: "Skillsaw › PRD The Knowledge Base as One Artifact › FR-4". */
  function labelOf(page, id) {
    const where = page.overview
      ? 'Ember Workbench › Overview'
      : page.index
        ? page.title
        : (page.group ? page.group.title + ' › ' : '') + (page.label ? page.label + ' ' : '') + page.title
    const end = id ? ' › ' + id : ''
    return cut(where, 128 - bytes(end)) + end
  }

  // ---------- the two kinds of links ----------
  const here = () => parse(location.hash)
  const appLink = () => (ARTIFACT ? ARTIFACT + location.hash : '')
  const shellQuote = (s) => "'" + s.replace(/'/g, "'\\''") + "'"
  /** The links that open this page in Claude Code, with the repo of the site and the repo of the page. */
  function codeLinks() {
    const r = here()
    const anchor = anchorOf(r.page, r.part)
    const slug = r.page.overview ? '' : r.page.key.split('/')[0]
    const repo = slug && wb.projects && wb.projects[slug] ? wb.projects[slug].repo : ''
    const repos = [HOME].concat(repo && repo !== HOME ? [repo] : [])
    const prompt = ARTIFACT
      ? `${SKILL} ${ARTIFACT} ${anchor}`
      : `Read the page ${anchor} of the Ember Workbench knowledge base: node ember-workbench/_tree/workbench-tree.mjs where ${anchor} gives its repo and file.`
    const q = encodeURIComponent(prompt)
    const repoParam = repos.map((x) => x.split('/').map(encodeURIComponent).join('/')).join(',')
    return {
      anchor,
      repos,
      prompt,
      web: `https://claude.ai/code?prompt=${q}&repositories=${repoParam}`,
      cli: `claude-cli://open?repo=${HOME}&q=${q}`,
      desktop: `claude://code/new?q=${q}`,
      command: `claude ${shellQuote(prompt)}`,
    }
  }

  // ---------- the status line ----------
  const toastEl = make('div', 'wb-jn wb-toast')
  toastEl.setAttribute('role', 'status')
  toastEl.hidden = true
  let toastTimer = 0
  function toast(text) {
    toastEl.textContent = text
    toastEl.hidden = false
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => (toastEl.hidden = true), 3200)
  }
  async function copy(text, said) {
    try {
      await navigator.clipboard.writeText(text)
      toast(said || 'Copied.')
    } catch (e) {
      const area = make('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.cssText = 'position:fixed;left:-9999px;top:0'
      document.body.append(area)
      area.select()
      let ok = false
      try {
        ok = document.execCommand('copy')
      } catch (err) {}
      area.remove()
      toast(ok ? said || 'Copied.' : 'This view cannot copy. The text: ' + cut(text, 300))
    }
  }

  // ---------- the theme of the Joinery parts ----------
  const isDark = () =>
    root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
  function syncDark() {
    const dark = isDark()
    for (const el of document.querySelectorAll('.wb-jn')) el.classList.toggle('dark', dark)
  }
  new MutationObserver(syncDark).observe(root, { attributes: true, attributeFilter: ['data-theme'] })
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncDark)

  // ---------- the menus (Joinery dropdown menu) ----------
  let openMenu = null
  function button(label, name, variant, extra) {
    const b = make('button', `jn-button jn-button-variant-${variant || 'outline'} jn-button-size-sm wb-btn`)
    b.type = 'button'
    if (name) b.append(icon(name))
    if (label) b.append(make('span', 'wb-label', label))
    if (extra) b.append(icon(extra))
    return b
  }
  function closeMenu(focus) {
    if (!openMenu) return
    const { el, trigger } = openMenu
    el.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    openMenu = null
    if (focus) trigger.focus()
  }
  /** A menu of a trigger. `items()` gives the rows when the menu opens, so each link is of the page on show. */
  function menu(trigger, title, items) {
    const el = make('div', 'wb-jn jn-dropdown-menu-content wb-menu')
    el.setAttribute('role', 'menu')
    el.setAttribute('aria-label', title)
    el.dataset.state = 'open'
    el.dataset.side = 'bottom'
    el.hidden = true
    document.body.append(el)
    trigger.setAttribute('aria-haspopup', 'menu')
    trigger.setAttribute('aria-expanded', 'false')
    const rows = () => [...el.querySelectorAll('[role="menuitem"]:not([aria-disabled="true"])')]
    function fill() {
      el.textContent = ''
      for (const it of items()) {
        if (it.separator) {
          const s = make('div', 'jn-dropdown-menu-separator')
          s.setAttribute('role', 'separator')
          el.append(s)
          continue
        }
        if (it.heading || it.note) {
          const h = make('div', it.heading ? 'jn-dropdown-menu-label' : 'jn-dropdown-menu-label wb-note', it.heading || it.note)
          h.setAttribute('role', 'presentation')
          el.append(h)
          continue
        }
        const row = it.href ? make('a', 'jn-dropdown-menu-item wb-item') : make('button', 'jn-dropdown-menu-item wb-item')
        row.setAttribute('role', 'menuitem')
        row.tabIndex = -1
        if (it.href) {
          row.href = it.href
          row.target = '_blank'
          row.rel = 'noopener'
        } else row.type = 'button'
        const text = make('span', 'wb-item-text')
        text.append(make('span', 'wb-item-label', it.label))
        if (it.sub) text.append(make('span', 'wb-item-sub', it.sub))
        row.append(text)
        if (it.kbd) row.append(make('span', 'jn-dropdown-menu-shortcut', it.kbd))
        row.addEventListener('click', (e) => {
          if (!it.href) e.preventDefault()
          closeMenu(!it.keepFocus)
          if (it.action) it.action()
        })
        el.append(row)
      }
    }
    function open(first) {
      if (openMenu) closeMenu(false)
      fill()
      syncDark()
      el.hidden = false
      trigger.setAttribute('aria-expanded', 'true')
      openMenu = { el, trigger }
      const r = trigger.getBoundingClientRect()
      const w = el.offsetWidth
      el.style.top = Math.round(r.bottom + 6) + 'px'
      el.style.left = Math.round(Math.max(8, Math.min(r.right - w, innerWidth - w - 8))) + 'px'
      const list = rows()
      if (list.length) (first === 'last' ? list[list.length - 1] : list[0]).focus()
    }
    trigger.addEventListener('click', () => (openMenu && openMenu.el === el ? closeMenu(true) : open()))
    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        open(e.key === 'ArrowUp' ? 'last' : 'first')
      }
    })
    el.addEventListener('keydown', (e) => {
      const list = rows()
      const at = list.indexOf(document.activeElement)
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const next = e.key === 'ArrowDown' ? at + 1 : at - 1
        list[(next + list.length) % list.length].focus()
      } else if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault()
        list[e.key === 'Home' ? 0 : list.length - 1].focus()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        closeMenu(true)
      } else if (e.key === 'Tab') closeMenu(false)
    })
    return { open }
  }
  document.addEventListener('pointerdown', (e) => {
    if (openMenu && !openMenu.el.contains(e.target) && !openMenu.trigger.contains(e.target)) closeMenu(false)
  })
  addEventListener('resize', () => closeMenu(false))
  addEventListener('blur', () => closeMenu(false))

  // ---------- the top bar ----------
  const toolsBar = document.querySelector('.sk-top .sk-tools')
  const stage = document.querySelector('.kbv-stage')
  const bar = make('div', 'wb-jn wb-app')
  bar.setAttribute('role', 'group')
  bar.setAttribute('aria-label', 'App')
  const commentBtn = button('Comment', 'comment')
  commentBtn.hidden = true
  commentBtn.setAttribute('aria-pressed', 'false')
  commentBtn.title = 'Comment on a part of the page'
  const appBtn = button('Open in app', 'app', 'outline', 'down')
  const codeBtn = button('Open in Claude Code', 'code', 'outline', 'down')
  const setBtn = button('', 'gear', 'ghost')
  setBtn.classList.replace('jn-button-size-sm', 'jn-button-size-icon-sm')
  setBtn.setAttribute('aria-label', 'App settings')
  setBtn.title = 'App settings'
  setBtn.hidden = !inClaude
  bar.append(commentBtn, appBtn, codeBtn, setBtn)
  if (toolsBar) toolsBar.insertBefore(bar, toolsBar.querySelector('.kbv-md'))
  document.body.append(toastEl)
  const banner = make('p', 'wb-jn wb-banner')
  banner.setAttribute('role', 'status')
  banner.hidden = true
  if (stage) stage.append(banner)

  let desktop = null
  let inApp = false
  let installState = inClaude ? 'unknown' : 'unavailable'
  let perms = {}
  let user = null
  let comments = null
  let ca = null

  menu(appBtn, 'Open in app', () => {
    const out = [{ heading: 'Ember Workbench app' }]
    if (inApp) out.push({ note: 'This window is the app.' })
    else if (desktop && desktop.install && installState === 'available')
      out.push({ label: 'Install as app', sub: 'Its own window, menu and shortcut', action: install })
    else if (desktop && desktop.install && installState === 'installed' && typeof desktop.install.open === 'function')
      out.push({ label: 'Open the app', sub: 'At this page', action: openApp })
    if (ARTIFACT) {
      out.push({ label: 'Open on claude.ai', sub: 'This page, in a new tab', href: appLink() })
      out.push({ label: 'Copy app link', sub: 'The claude.ai link of this page', action: () => copy(appLink(), 'The app link is copied.') })
    }
    if (!inApp && installState !== 'available' && installState !== 'installed')
      out.push({ note: ARTIFACT ? 'To install the app, open this page in the Claude desktop app.' : 'The app is the claude.ai artifact of this bundle. It has no link yet.' })
    return out
  })
  menu(codeBtn, 'Open in Claude Code', () => {
    const l = codeLinks()
    return [
      { heading: ARTIFACT ? 'Work the comments of this page' : 'Read this page in Claude Code' },
      { label: 'Open in Claude Code on the web', sub: l.repos.join(', '), href: l.web },
      { label: 'Copy the link for Claude Code', sub: 'claude-cli:// opens a terminal', action: () => copy(l.cli, 'The Claude Code link is copied.') },
      { label: 'Copy the link for the Claude app', sub: 'claude:// opens the Code tab', action: () => copy(l.desktop, 'The Claude app link is copied.') },
      { label: 'Copy the command', sub: 'Run it in a checkout of ' + HOME, action: () => copy(l.command, 'The command is copied.') },
      { separator: true },
      { note: 'Anchor: ' + l.anchor },
    ]
  })

  async function install() {
    try {
      const r = await desktop.install.request()
      if (r === 'installed') toast('Claude installs the app.')
      else if (r === 'failed') toast('The install did not work.')
      installState = await desktop.install.state().catch(() => installState)
    } catch (e) {
      toast('The install did not start. Try again.')
    }
  }
  async function openApp() {
    try {
      const r = await desktop.install.open()
      if (r === 'failed' || r === 'unavailable') toast('The app did not open.')
    } catch (e) {
      toast('The app did not open.')
    }
  }

  // ---------- the frames ----------
  let frame = null // the frame on show
  let shown = null // its page
  let boxes = {}
  const frames = () => (stage ? [...stage.querySelectorAll('iframe.kbv-frame')] : [])
  const tellFrame = (f, msg) => {
    try {
      if (f && f.contentWindow) f.contentWindow.postMessage(Object.assign({ skillsawKb: 1 }, msg), opaque ? '*' : location.origin)
    } catch (e) {}
  }
  const pathOf = (f) => {
    try {
      return new URL(f.getAttribute('src'), location.href).pathname
    } catch (e) {
      return ''
    }
  }
  // The viewer swaps the frames when the next page is ready: the frame with the class `on` is on show.
  function watchFrames() {
    const f = stage ? stage.querySelector('iframe.kbv-frame.on') : null
    if (f === frame) return
    frame = f
    shown = f ? pageAt(pathOf(f)) || here().page : null
    boxes = {}
    if (f) tellFrame(f, { comment: commentOn(), tools: !!comments })
    shownChanged()
  }
  if (stage) new MutationObserver(watchFrames).observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] })

  // ---------- comments (FR-6, FR-7, FR-8) ----------
  let threads = []
  let shellMode = false
  let localMode = false
  let composing = null // { page, part } of the composer this page opened
  let revealing = null // { id, page, part, until }
  const commentOn = () => shellMode || localMode

  function syncMode() {
    const on = commentOn()
    root.classList.toggle('wb-commenting', on)
    commentBtn.setAttribute('aria-pressed', String(on))
    banner.hidden = !on
    banner.textContent = 'Comment mode: click a part of the page, or press Tab and Enter. Esc stops.'
    for (const f of frames()) tellFrame(f, { comment: on })
  }
  function stopComment() {
    if (shellMode && ca) {
      try {
        ca.exitMode()
      } catch (e) {}
    }
    if (localMode) {
      localMode = false
      syncMode()
    }
  }
  commentBtn.addEventListener('click', () => {
    if (shellMode) return stopComment()
    localMode = !localMode
    syncMode()
  })
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && commentOn() && !openMenu && !(dialog && dialog.open)) stopComment()
  })

  /** A point of the document for a box in a frame: near the top right of the part, while the part is in view. */
  function pointOf(f, box) {
    if (!f || !box) return null
    const r = f.getBoundingClientRect()
    const top = Math.max(box.y, 0)
    const bottom = Math.min(box.y + box.h, r.height)
    if (bottom - top < 12) return null
    const right = Math.min(box.x + box.w, r.width)
    const x = Math.max(box.x + 8, right - 16)
    const y = Math.min(top + 14, bottom - 4)
    return { x: Math.round(r.left + f.clientLeft + x + scrollX), y: Math.round(r.top + f.clientTop + y + scrollY) }
  }
  function pagePoint(f) {
    if (!f) return null
    const r = f.getBoundingClientRect()
    return { x: Math.round(r.left + r.width - 28 + scrollX), y: Math.round(r.top + 20 + scrollY) }
  }
  function pointFor(anchor) {
    const a = parseAnchor(anchor)
    if (!a || !frame || a.page !== shown) return null
    return a.part ? pointOf(frame, boxes[a.part]) : pagePoint(frame)
  }

  /** Where each pin goes (FR-7): a point for each thread of the page on show, null for the others. */
  function place() {
    if (!ca) return
    const map = {}
    for (const t of threads) map[t.id] = pointFor(t.anchor)
    if (composing) {
      if (composing.page !== shown) map.composer = null
      else if (!composing.part) map.composer = pagePoint(frame)
      else if (composing.part in boxes) map.composer = pointOf(frame, boxes[composing.part])
    }
    try {
      ca.placed(map)
    } catch (e) {}
  }
  /** The parts that the frame tells the place of: the parts of the threads, the composer and a reveal. */
  function ask() {
    if (!frame) return
    const ids = new Set()
    for (const t of threads) {
      const a = parseAnchor(t.anchor)
      if (a && a.page === shown && a.part) ids.add(a.part)
    }
    if (composing && composing.page === shown && composing.part) ids.add(composing.part)
    if (revealing && revealing.page === shown && revealing.part) ids.add(revealing.part)
    tellFrame(frame, { ask: [...ids] })
  }
  function shownChanged() {
    ask()
    place()
    if (revealing && revealing.page === shown) {
      if (revealing.part) tellFrame(frame, { go: revealing.part })
      else finishReveal()
    }
    menuSoon()
    foldIndexes()
  }
  function finishReveal() {
    if (!revealing || !ca) return
    const r = revealing
    revealing = null
    if (Date.now() > r.until) return
    const at = (r.part ? pointOf(frame, boxes[r.part]) : pagePoint(frame)) || frame
    if (r.part) tellFrame(frame, { flash: r.part })
    ca.open(r.id, at).catch(() => {})
  }

  function onMode(on) {
    const was = shellMode
    shellMode = !!on
    if (was && !shellMode) {
      threads = []
      place()
    }
    if (shellMode) localMode = false
    syncMode()
  }
  function onThreads(list) {
    threads = Array.isArray(list) ? list.filter((t) => t && typeof t.id === 'string') : []
    ask()
    place()
  }
  function onReveal(id) {
    const t = threads.find((x) => x.id === id)
    const a = t && parseAnchor(t.anchor)
    if (!a) return
    revealing = { id, page: a.page, part: a.part, until: Date.now() + 8000 }
    const next = routeOf(a.page, a.part)
    if (a.page === shown) {
      if (a.part) {
        tellFrame(frame, { go: a.part })
        ask()
      } else finishReveal()
    } else if (next !== location.hash && !(next === '' && !location.hash)) location.hash = next || '#'
  }
  function onComposing(open) {
    if (!open && composing) {
      composing = null
      ask()
      place()
    }
  }
  function errorText(e) {
    const code = e && e.code
    if (code === 'consent_required') return 'Not posted: allow this page to comment as you, then try again.'
    if (code === 'forbidden') return 'You cannot comment on this page.'
    if (code === 'rate_limited') return 'Too many comments at once. Wait a moment.'
    if (code === 'invalid' || code === 'transform_error') return 'Claude did not take the place of this comment.'
    return 'The composer did not open. Try again.'
  }

  /** A part was picked in the frame: open the composer of Claude at it, with its anchor (FR-6). */
  async function onPick(d, f) {
    if (!comments || !shown) return
    const page = shown
    const ids = [d.id].concat(Array.isArray(d.parents) ? d.parents.filter((x) => typeof x === 'string') : [])
    let anchor = ''
    for (const id of ids)
      if (bytes(anchorOf(page, id)) <= 256) {
        anchor = anchorOf(page, id)
        break
      }
    if (!anchor && bytes(anchorOf(page, '')) <= 256) anchor = anchorOf(page, '')
    if (!anchor) return toast('This part has no name that a comment can keep.')
    const part = anchor.includes('#') ? anchor.slice(anchor.indexOf('#') + 1) : ''
    const box = d.box && typeof d.box === 'object' ? d.box : null
    const at = pointOf(f, box) || f
    if (localMode) {
      localMode = false
      syncMode()
    }
    if (!ca) {
      try {
        await comments.openComposer({ element: f })
      } catch (e) {
        toast(errorText(e))
      }
      return
    }
    composing = { page, part }
    ask()
    try {
      const r = await ca.compose(anchor, at, { label: labelOf(page, d.id), detail: cut(d.detail || d.text || '', 512) })
      if (!r || !r.opened) composing = null
    } catch (e) {
      composing = null
      toast(errorText(e))
    }
    place()
  }

  addEventListener('message', (e) => {
    const d = e.data
    if (!d || typeof d !== 'object' || d.skillsawKb !== 1 || typeof d.type !== 'string') return
    if (!opaque && e.origin !== location.origin) return
    const f = frames().find((x) => x.contentWindow === e.source)
    if (!f) return
    const current = f === frame
    if (d.type === 'parts') {
      tellFrame(f, { comment: commentOn(), tools: !!comments })
      if (current) ask()
    } else if (d.type === 'boxes' && current && d.boxes && typeof d.boxes === 'object') {
      boxes = d.boxes
      place()
      if (revealing && revealing.page === shown && revealing.part in boxes) finishReveal()
    } else if (d.type === 'pick' && current && typeof d.id === 'string' && d.id) {
      onPick(d, f)
    } else if (d.type === 'palette') {
      openPalette()
    } else if (d.type === 'exit') {
      stopComment()
    }
  })
  addEventListener('resize', place)

  async function setupComments(c) {
    comments = c
    if (!c) return refreshSettings()
    commentBtn.hidden = false
    for (const f of frames()) tellFrame(f, { tools: true })
    if (typeof c.customAnchors === 'function') {
      try {
        ca = await c.customAnchors({ mode: onMode, threads: onThreads, reveal: onReveal, composing: onComposing })
      } catch (e) {
        ca = null
      }
    }
    place()
    menuSoon()
    refreshSettings()
  }

  // ---------- the palette ----------
  function openPalette() {
    if (window.WorkbenchPalette) window.WorkbenchPalette.open()
  }

  // ---------- the desktop app (FR-3, FR-4) ----------
  /** An open book on an ember tile: the icon of the app, and the black shape of the menu bar item. */
  function drawIcon(size, tray) {
    const c = make('canvas')
    c.width = c.height = size
    const g = c.getContext('2d')
    const s = size / 256
    if (!tray) {
      const grad = g.createLinearGradient(0, 0, size, size)
      grad.addColorStop(0, '#f97316')
      grad.addColorStop(1, '#9a3412')
      g.fillStyle = grad
      g.beginPath()
      if (g.roundRect) g.roundRect(0, 0, size, size, 56 * s)
      else g.rect(0, 0, size, size)
      g.fill()
    }
    const pad = tray ? 0.82 : 1
    g.save()
    g.translate(128 * s, 132 * s)
    g.scale(pad, pad)
    g.fillStyle = tray ? '#000' : '#fff7ed'
    for (const side of [-1, 1]) {
      g.beginPath()
      g.moveTo(side * 6 * s, -58 * s)
      g.quadraticCurveTo(side * 40 * s, -80 * s, side * 92 * s, -70 * s)
      g.lineTo(side * 92 * s, 58 * s)
      g.quadraticCurveTo(side * 40 * s, 48 * s, side * 6 * s, 70 * s)
      g.closePath()
      g.fill()
    }
    if (!tray) {
      g.strokeStyle = '#c2410c'
      g.lineWidth = 7 * s
      g.lineCap = 'round'
      for (const side of [-1, 1])
        for (const y of [-34, -12, 10]) {
          g.beginPath()
          g.moveTo(side * 24 * s, y * s)
          g.lineTo(side * 72 * s, (y - 4) * s)
          g.stroke()
        }
    }
    g.restore()
    return c.toDataURL('image/png')
  }
  const show = () => desktop && desktop.window && desktop.window.show().catch(() => {})
  const goTo = (hash) => () => {
    show()
    if (hash !== location.hash) location.hash = hash || '#'
  }
  const newest = () =>
    docs
      .filter((d) => d.date)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .slice(0, 5)

  let menuTimer = 0
  const menuSoon = () => {
    if (!inApp) return
    clearTimeout(menuTimer)
    menuTimer = setTimeout(setMenu, 300)
  }
  /** The menus of the app: Go and Page, with the Edit menu, which makes Cmd+C and Cmd+V work. */
  function setMenu() {
    if (!desktop || !desktop.Menu) return
    const l = codeLinks()
    const page = []
    if (comments) page.push({ label: 'Comment on a Part', click: () => ((localMode = true), syncMode()) })
    page.push({ label: 'Copy App Link', accelerator: 'CmdOrCtrl+Shift+C', enabled: !!ARTIFACT, click: () => copy(appLink(), 'The app link is copied.') })
    page.push({ label: 'Open in Claude Code', href: l.web })
    if (ARTIFACT) page.push({ label: 'Open on claude.ai', href: appLink() })
    page.push({ type: 'separator' }, { label: 'Markdown', click: () => document.querySelector('.kbv-md') && document.querySelector('.kbv-md').click() })
    desktop.Menu.setApplicationMenu([
      { role: 'editMenu' },
      {
        label: 'Go',
        submenu: [
          { label: 'Search the Knowledge Base', click: openPalette },
          { label: 'Overview', accelerator: 'CmdOrCtrl+Shift+H', click: goTo('') },
          { label: "What's New", click: goTo('#whats-new') },
          { type: 'separator' },
          { label: 'Back', accelerator: 'CmdOrCtrl+[', click: () => history.back() },
          { label: 'Forward', accelerator: 'CmdOrCtrl+]', click: () => history.forward() },
        ],
      },
      { label: 'Page', submenu: page },
    ]).catch(() => {})
  }
  let trayOn = false
  function setTray() {
    const menuItems = [
      { label: 'Search the Knowledge Base', click: () => (show(), openPalette()) },
      { label: "What's New", click: goTo('#whats-new') },
      { type: 'separator' },
      { label: 'Newest Pages', enabled: false },
      ...newest().map((d) => ({ label: cut(d.title, 60), click: goTo(routeOf(d, '')) })),
    ]
    if (ARTIFACT) menuItems.push({ type: 'separator' }, { label: 'Open on claude.ai', href: ARTIFACT })
    desktop.tray
      .set({ icon: drawIcon(36, true), toolTip: 'Search and read the plans of the Workbench tools', menu: menuItems })
      .then((ok) => (trayOn = !!ok))
      .catch(() => (trayOn = false))
  }
  let shortcutOn = false
  function setShortcut() {
    if (shortcutOn) return
    desktop.globalShortcut
      .register(SHORTCUT, () => {
        show()
        openPalette()
      })
      .then((ok) => (shortcutOn = !!ok))
      .catch(() => (shortcutOn = false))
  }
  /** Turns on what the person allowed, and off what they took back. Never asks: only a click asks. */
  function applyPerms() {
    if (perms['menu-bar'] === 'granted') setTray()
    else if (trayOn) desktop.tray.remove().catch(() => {}), (trayOn = false)
    if (perms.shortcuts === 'granted') setShortcut()
    else if (shortcutOn) desktop.globalShortcut.unregister(SHORTCUT).catch(() => {}), (shortcutOn = false)
  }
  async function readPerms() {
    try {
      perms = (await desktop.permissions.state()) || {}
    } catch (e) {
      perms = {}
    }
  }
  async function turnOn(name) {
    try {
      perms = (await desktop.permissions.request([name])) || perms
    } catch (e) {
      toast('Claude did not ask. Open the app window and try again.')
    }
    applyPerms()
    refreshSettings()
  }
  async function manage() {
    try {
      await desktop.permissions.manage()
    } catch (e) {
      toast('The Permissions dialog did not open.')
    }
    await readPerms()
    applyPerms()
    refreshSettings()
  }
  async function setupDesktop(d) {
    desktop = d
    if (d && d.window) {
      inApp = true
      installState = 'installed'
      root.classList.add('wb-in-app')
      if (d.app && d.app.dock) d.app.dock.setIcon(drawIcon(256, false)).catch(() => {})
      d.window.setOptions(WINDOW).catch(() => {})
      setMenu()
      await readPerms()
      applyPerms()
    } else if (d && d.install) {
      installState = await d.install.state().catch(() => 'unavailable')
    } else installState = 'unavailable'
    refreshSettings()
  }

  // ---------- App settings (Joinery dialog) ----------
  let dialog = null
  let dialogBody = null
  function buildDialog() {
    dialog = make('dialog', 'wb-jn jn-dialog-content wb-dialog')
    dialog.dataset.state = 'open'
    dialog.setAttribute('aria-labelledby', 'wb-set-title')
    const head = make('div', 'jn-dialog-header')
    const title = make('h2', 'jn-dialog-title', 'App settings')
    title.id = 'wb-set-title'
    head.append(title, make('p', 'jn-dialog-description', data.title))
    dialogBody = make('div', 'wb-set')
    const foot = make('div', 'jn-dialog-footer')
    const done = button('Done', '', 'outline')
    done.addEventListener('click', () => dialog.close())
    foot.append(done)
    const x = button('', 'close', 'ghost')
    x.classList.replace('jn-button-size-sm', 'jn-button-size-icon-sm')
    x.classList.add('jn-dialog-close')
    x.setAttribute('aria-label', 'Close')
    x.addEventListener('click', () => dialog.close())
    dialog.append(head, dialogBody, foot, x)
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect()
        const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
        if (!inside) dialog.close()
      }
    })
    dialog.addEventListener('close', () => setBtn.focus())
    document.body.append(dialog)
  }
  const STATE = { granted: 'On', prompt: 'Not asked', denied: 'Off', unavailable: 'Not available' }
  function row(title, text, badge, action) {
    const r = make('div', 'wb-set-row')
    const words = make('div', 'wb-set-words')
    words.append(make('p', 'wb-set-title', title))
    if (text) words.append(make('p', 'wb-set-text', text))
    r.append(words)
    if (badge) r.append(make('span', 'jn-badge jn-badge-variant-' + (badge === 'On' ? 'default' : 'outline'), badge))
    if (action) {
      const b = button(action.label, '', 'outline')
      b.addEventListener('click', action.run)
      r.append(b)
    }
    return r
  }
  async function refreshSettings() {
    if (!dialog || !dialog.open) return
    const body = make('div', 'wb-set')
    const who = make('div', 'wb-set-who')
    if (user) {
      const me = await user.me()
      const img = make('img', 'wb-avatar')
      img.alt = ''
      if (/^(data:image\/|https:\/\/|\/)/.test(me.avatarUrl || '')) img.src = me.avatarUrl
      const p = make('p', 'wb-set-text')
      if (me.name) {
        p.append(document.createTextNode('Signed in through Claude as '))
        p.append(make('b', '', me.name))
      } else p.textContent = me.id ? 'Signed in through Claude.' : 'Not signed in to Claude here.'
      who.append(img, p)
    } else who.append(make('p', 'wb-set-text', inClaude ? 'Claude does not tell this view who is signed in.' : 'Open the app on claude.ai to sign in.'))
    body.append(who)

    const appSec = make('section', 'wb-set-sec')
    appSec.append(make('h3', 'wb-set-h', 'Desktop app'))
    if (inApp && desktop.permissions) {
      const perm = (name, title, text) => {
        const st = perms[name] || 'unavailable'
        const action =
          st === 'prompt' ? { label: 'Turn on', run: () => turnOn(name) } : st === 'denied' ? { label: 'Permissions', run: manage } : null
        appSec.append(row(title, text, STATE[st] || st, action))
      }
      perm('shortcuts', 'Shortcut ⌥⇧K', 'Opens the search from any app.')
      perm('menu-bar', 'Menu bar item', "Search, What's new and the newest pages.")
    } else if (installState === 'available') appSec.append(row('Not installed', 'Its own window, the ⌥⇧K shortcut and a menu bar item.', '', { label: 'Install as app', run: install }))
    else if (installState === 'installed') appSec.append(row('Installed', 'Open it from your apps or from here.', '', desktop.install.open ? { label: 'Open the app', run: openApp } : null))
    else appSec.append(row('Not available here', 'Open this page in the Claude desktop app to install it.', '', null))
    body.append(appSec)

    const comSec = make('section', 'wb-set-sec')
    comSec.append(make('h3', 'wb-set-h', 'Comments'))
    if (comments) {
      let send = 'off'
      try {
        send = await comments.canSendToClaude()
      } catch (e) {}
      const SEND = {
        available: 'Send to Claude in the composer makes Claude Code work the comment.',
        writers_only: 'Only people who can edit the artifact can send a comment to Claude.',
        no_session: 'No Claude session can take a comment now. Use Open in Claude Code.',
        off: 'Send to Claude is off here. Use Open in Claude Code.',
      }
      comSec.append(row('Comments are on', SEND[send] || SEND.off, '', null))
    } else {
      const r = row('Not in this view', 'Comment on claude.ai: the comments are in the artifact.', '', null)
      if (ARTIFACT) {
        const a = make('a', 'jn-button jn-button-variant-link jn-button-size-sm', 'Comment on claude.ai')
        a.href = appLink()
        a.target = '_blank'
        a.rel = 'noopener'
        r.append(a)
      }
      comSec.append(r)
    }
    body.append(comSec)
    dialogBody.replaceWith(body)
    dialogBody = body
    syncDark()
  }
  setBtn.addEventListener('click', () => {
    if (!dialog) buildDialog()
    syncDark()
    dialog.showModal()
    refreshSettings()
  })

  // ---------- the tree: the Indexes group folds ----------
  let indexFold = null
  function foldIndexes() {
    if (!indexFold) {
      const title = [...document.querySelectorAll('.kbv-tree .sk-group-title')].find((t) => t.textContent === 'Indexes')
      const list = title && title.nextElementSibling
      if (!list) return
      const b = make('button', 'wb-fold')
      b.type = 'button'
      b.textContent = 'Indexes'
      b.append(make('span', '', String(list.children.length)))
      b.setAttribute('aria-expanded', 'false')
      b.addEventListener('click', () => {
        const open = list.hidden
        list.hidden = !open
        b.setAttribute('aria-expanded', String(open))
      })
      list.hidden = true
      title.textContent = ''
      title.append(b)
      indexFold = { b, list }
    }
    if (here().page.index && indexFold.list.hidden) indexFold.b.click()
  }

  // ---------- start ----------
  syncDark()
  watchFrames()
  foldIndexes()
  addEventListener('hashchange', () => {
    foldIndexes()
    menuSoon()
  })
  if (inClaude) {
    const use = (name) => Promise.resolve(window.claude.use(name)).catch(() => null)
    use('desktop').then(setupDesktop)
    use('user').then((u) => {
      user = u
      refreshSettings()
    })
    use('comments').then(setupComments)
  }

  window.WorkbenchApp = { parse, routeOf, anchorOf, parseAnchor, labelOf, codeLinks, appLink, pageAt, drawIcon }
})()
