// The app layer of the bundle in a browser (docs/prd/2026-12-05-kb-desktop-comments, WI-3 to WI-7).
// It needs Playwright and a bundle: run `node workbench-tree.mjs bundle` first. With either missing,
// each test is skipped. The bundle is served at https://kb.test/, and `window.claude` is a stub in
// the viewer: a browser with no Claude, claude.ai in a browser, and the window of the desktop app.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { skillsawRepo } from './skillsaw.mjs'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const DIR = process.env.WB_BUNDLE || join(HERE, 'out/bundle')
// Mermaid is a dependency of the skillsaw CLI: take it from the skillsaw checkout (skillsaw.mjs).
const MERMAID = (() => {
  try {
    return join(skillsawRepo(), 'packages/cli/node_modules/mermaid/dist/mermaid.min.js')
  } catch {
    return join(HERE, 'node_modules/mermaid/dist/mermaid.min.js')
  }
})()
const ORIGIN = 'https://kb.test'
const KB_BUNDLE = 'skillsaw/prd/2026-12-04-kb-bundle'
const LADDER = 'skillsaw/prd/2026-12-04-polish-ladder'

let chromium = null
try {
  chromium = createRequire(import.meta.url)('playwright').chromium
} catch (e) {}
const skip = !chromium ? 'Playwright is not installed' : !existsSync(join(DIR, 'index.html')) ? `no bundle at ${DIR}` : false

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.md': 'text/markdown', '.txt': 'text/plain', '.svg': 'image/svg+xml', '.png': 'image/png', '.bin': 'application/octet-stream' }

/** The stub of window.claude in the viewer. `mode`: none, browser (claude.ai in a browser) or app. */
function stub({ mode, perms, comments = true }) {
  if (window.top !== window || mode === 'none') return
  const calls = (window.__calls = [])
  const log = (...a) => calls.push(a)
  window.__granted = Object.assign({ shortcuts: 'granted', 'menu-bar': 'prompt', 'full-access': 'unavailable', overlay: 'unavailable', notifications: 'unavailable' }, perms || {})
  const ca = {
    compose: async (anchor, at, opts) => (log('compose', anchor, at instanceof Element ? 'element' : at, opts), { opened: true }),
    open: async (id, at) => log('open', id, at instanceof Element ? 'element' : at),
    placed: (map) => log('placed', JSON.parse(JSON.stringify(map))),
    domAnchor: () => ['x', { x: 0, y: 0 }],
    exitMode: () => (log('exitMode'), window.__cb && window.__cb.mode(false)),
    release: () => {},
    areas: false,
  }
  const desktopApp = {
    install: { state: async () => 'installed', request: async () => 'installed' },
    window: { setOptions: async (o) => (log('setOptions', o), { applied: 'now', reloading: false, options: o }), show: async () => log('show') },
    Menu: { setApplicationMenu: async (t) => log('menu', JSON.parse(JSON.stringify(t))) },
    app: { dock: { setIcon: async (png) => (log('icon', png.slice(0, 22), png.length), { written: true }) } },
    permissions: {
      state: async (n) => (n ? window.__granted[n] : Object.assign({}, window.__granted)),
      request: async (names) => {
        log('request', names)
        for (const n of names) if (window.__granted[n] === 'prompt') window.__granted[n] = 'granted'
        return Object.assign({}, window.__granted)
      },
      manage: async () => log('manage'),
    },
    tray: { set: async (o) => (log('tray', JSON.parse(JSON.stringify(o))), true), remove: async () => log('tray-remove') },
    globalShortcut: { register: async (k, cb) => (log('shortcut', k), (window.__shortcut = cb), true), unregister: async (k) => log('unshortcut', k) },
  }
  const desktopBrowser = { install: { state: async () => 'available', request: async () => (log('install'), 'installed') } }
  window.claude = {
    use: async (name) => {
      await new Promise((r) => setTimeout(r, 30))
      if (name === 'desktop') return mode === 'app' ? desktopApp : desktopBrowser
      if (name === 'user')
        return { me: async () => ({ id: 'u_1', name: 'Test Person', avatarUrl: 'data:image/png;base64,iVBORw0KGgo=', color: '#c2410c', email: null, isOwner: true, canEdit: true }) }
      if (name === 'comments' && comments)
        return {
          customAnchors: async (cb) => {
            window.__cb = cb
            cb.mode(false)
            return ca
          },
          canSendToClaude: async () => 'available',
          openComposer: async () => ({ opened: true }),
        }
      return null
    },
  }
}

describe('the app layer of the bundle', { skip }, () => {
  let browser
  before(async () => {
    browser = await chromium.launch()
  })
  after(async () => browser && browser.close())

  async function open(hash = '', { mode = 'none', perms, comments, theme } = {}) {
    const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, colorScheme: theme || 'light' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(String(e)))
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url())
      if (url.origin === ORIGIN) {
        const file = join(DIR, decodeURIComponent(url.pathname))
        if (!existsSync(file)) return route.fulfill({ status: 404, body: 'not found' })
        return route.fulfill({ status: 200, contentType: TYPES[extname(file)] || 'application/octet-stream', body: readFileSync(file) })
      }
      if (url.hostname === 'cdn.jsdelivr.net' && /\/mermaid@[\d.]+\/dist\/mermaid\.min\.js$/.test(url.pathname) && existsSync(MERMAID))
        return route.fulfill({ status: 200, contentType: 'text/javascript', body: readFileSync(MERMAID), headers: { 'access-control-allow-origin': '*' } })
      return route.abort()
    })
    await page.addInitScript(stub, { mode, perms, comments })
    await page.goto(`${ORIGIN}/index.html${hash}`)
    await page.waitForSelector('iframe.kbv-frame.on')
    await page.waitForTimeout(300)
    return { page, errors, context }
  }
  const frameOf = (page) => page.frames().find((f) => f.url().includes('?kb=1') && f !== page.mainFrame())
  const shownFrame = async (page, path) => {
    for (let i = 0; i < 50; i++) {
      const f = page.frames().find((x) => x.url().includes(path))
      if (f && (await page.locator('iframe.kbv-frame.on').getAttribute('src')).includes(path)) return f
      await page.waitForTimeout(100)
    }
    throw new Error(`no frame on show for ${path}`)
  }
  const calls = (page, kind) => page.evaluate((k) => window.__calls.filter((c) => c[0] === k), kind)

  test('in a browser with no Claude: the two link menus, no install, no comments, no error (FR-10)', async () => {
    const { page, errors, context } = await open(`#skillsaw-prd-2026-12-04-kb-bundle--FR-4`)
    assert.equal(await page.locator('.wb-app button:has-text("Comment")').isVisible(), false)
    assert.equal(await page.locator('.wb-app [aria-label="App settings"]').isVisible(), false)
    await page.locator('.wb-app button:has-text("Open in Claude Code")').click()
    const web = await page.locator('.wb-menu:not([hidden]) a[role="menuitem"]').first().getAttribute('href')
    const url = new URL(web)
    assert.equal(url.origin + url.pathname, 'https://claude.ai/code')
    assert.match(url.searchParams.get('prompt'), new RegExp(`${KB_BUNDLE}#FR-4`))
    assert.equal(url.searchParams.get('repositories'), 'joegaudet/joegaudet.github.io,joegaudet/skillsaw')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.wb-menu:not([hidden])').count(), 0)
    await page.locator('.wb-app button:has-text("Open in app")').click()
    const items = await page.locator('.wb-menu:not([hidden])').innerText()
    assert.doesNotMatch(items, /Install as app/)
    // The parts get no Comment button (FR-10).
    const f = await shownFrame(page, KB_BUNDLE)
    assert.equal(await f.locator('.wb-part-comment').count(), 0)
    assert.deepEqual(errors, [])
    await context.close()
  })

  test('on claude.ai in a browser: Install as app, then a click on a part opens the composer with its anchor (FR-3, FR-6)', async () => {
    const { page, errors, context } = await open(`#skillsaw-prd-2026-12-04-kb-bundle`, { mode: 'browser' })
    await page.locator('.wb-app button:has-text("Open in app")').click()
    await page.locator('.wb-menu:not([hidden]) [role="menuitem"]:has-text("Install as app")').click()
    assert.equal((await calls(page, 'install')).length, 1)

    const comment = page.locator('.wb-app button:has-text("Comment")')
    await comment.waitFor({ state: 'visible' })
    await comment.click()
    assert.equal(await comment.getAttribute('aria-pressed'), 'true')
    const f = await shownFrame(page, KB_BUNDLE)
    await f.locator('#FR-4').scrollIntoViewIfNeeded()
    await f.locator('#FR-4').click({ position: { x: 40, y: 20 } })
    await page.waitForTimeout(200)
    const [c] = await calls(page, 'compose')
    assert.equal(c[1], `${KB_BUNDLE}#FR-4`)
    assert.match(c[3].label, /^Skillsaw › PRD .+ › FR-4$/)
    assert.ok(Buffer.byteLength(c[3].label) <= 128)
    assert.equal(typeof c[2].x, 'number')
    assert.equal(await comment.getAttribute('aria-pressed'), 'false', 'the Comment button stops after one pick')

    // The Comment button of the part tools does the same with comment mode off.
    await f.locator('#FR-4 > h3').hover()
    await f.locator('#FR-4 .wb-part-comment').click()
    await page.waitForTimeout(200)
    assert.equal((await calls(page, 'compose')).length, 2)
    assert.deepEqual(errors, [])
    await context.close()
  })

  test('comment mode works with the keyboard (NFR-4)', async () => {
    const { page, context } = await open(`#skillsaw-prd-2026-12-04-kb-bundle--FR-4`, { mode: 'browser' })
    await page.locator('.wb-app button:has-text("Comment")').waitFor({ state: 'visible' })
    await page.evaluate(() => window.__cb.mode(true))
    const f = await shownFrame(page, KB_BUNDLE)
    await page.waitForTimeout(100)
    assert.equal(await f.locator('#FR-4').getAttribute('tabindex'), '0')
    await f.locator('#FR-4').focus()
    await page.keyboard.press('Enter')
    await page.waitForTimeout(200)
    const [c] = await calls(page, 'compose')
    assert.equal(c[1], `${KB_BUNDLE}#FR-4`)
    const outline = await f.locator('#FR-4').evaluate((el) => getComputedStyle(el).outlineStyle)
    assert.equal(outline, 'solid')
    await page.keyboard.press('Escape')
    await page.waitForTimeout(100)
    assert.equal((await calls(page, 'exitMode')).length, 1)
    assert.equal(await f.locator('#FR-4').getAttribute('tabindex'), null)
    await context.close()
  })

  test('the pins follow their parts, and a thread on another page goes to the list (FR-7)', async () => {
    const { page, context } = await open(`#skillsaw-prd-2026-12-04-kb-bundle`, { mode: 'browser' })
    await page.locator('.wb-app button:has-text("Comment")').waitFor({ state: 'visible' })
    await page.evaluate(
      ([a, b]) => {
        window.__cb.mode(true)
        window.__cb.threads([
          { id: 't1', anchor: a, resolved: false, active: false },
          { id: 't2', anchor: b, resolved: false, active: false },
          { id: 't3', anchor: 'body > div:nth-child(3)', resolved: false, active: false },
        ])
      },
      [`${KB_BUNDLE}#FR-4`, `${LADDER}#WI-3`],
    )
    const f = await shownFrame(page, KB_BUNDLE)
    await f.locator('#FR-4').evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await page.waitForTimeout(250)
    let last = (await calls(page, 'placed')).at(-1)[1]
    assert.equal(last.t2, null)
    assert.equal(last.t3, null)
    assert.ok(last.t1 && typeof last.t1.y === 'number', 'FR-4 has a point')
    const y1 = last.t1.y
    await f.evaluate(() => scrollBy(0, 120))
    await page.waitForTimeout(250)
    last = (await calls(page, 'placed')).at(-1)[1]
    assert.ok(last.t1 && Math.abs(y1 - 120 - last.t1.y) <= 2, `the pin moves with the page: ${y1} → ${last.t1 && last.t1.y}`)
    await context.close()
  })

  test('a thread from the list opens its page at its part (FR-8)', async () => {
    const { page, context } = await open('', { mode: 'browser' })
    await page.locator('.wb-app button:has-text("Comment")').waitFor({ state: 'visible' })
    await page.evaluate((a) => {
      window.__cb.mode(true)
      window.__cb.threads([{ id: 't2', anchor: a, resolved: false, active: true }])
      window.__cb.reveal('t2')
    }, `${LADDER}#WI-3`)
    await shownFrame(page, LADDER)
    await page.waitForTimeout(600)
    assert.equal(await page.evaluate(() => location.hash), '#skillsaw-prd-2026-12-04-polish-ladder--WI-3')
    const opened = await calls(page, 'open')
    assert.equal(opened.length, 1)
    assert.equal(opened[0][1], 't2')
    await context.close()
  })

  test('in the app window: icon, window, menus, the granted shortcut, and no ask on load (FR-4, FR-5)', async () => {
    const { page, errors, context } = await open('', { mode: 'app' })
    await page.waitForTimeout(400)
    const [icon] = await calls(page, 'icon')
    assert.equal(icon[1], 'data:image/png;base64,')
    assert.ok(icon[2] < 256 * 1024 * 1.37)
    assert.equal((await calls(page, 'setOptions')).length, 1)
    const menu = (await calls(page, 'menu')).at(-1)[1]
    assert.deepEqual(menu[0], { role: 'editMenu' })
    assert.deepEqual(menu.slice(1).map((m) => m.label), ['Go', 'Page'])
    assert.deepEqual((await calls(page, 'shortcut')).map((c) => c[1]), ['Alt+Shift+K'])
    assert.equal((await calls(page, 'tray')).length, 0, 'menu-bar is at prompt: no tray and no ask on load')
    assert.equal((await calls(page, 'request')).length, 0)

    // The global shortcut shows the window and opens the search.
    await page.evaluate(() => window.__shortcut())
    await page.waitForSelector('dialog.wbp[open], .wbp-dialog[open], dialog[open]')
    await page.keyboard.press('Escape')

    // App settings: the name, and Turn on for the menu bar item.
    await page.locator('.wb-app [aria-label="App settings"]').click()
    await page.waitForSelector('dialog.wb-dialog[open] .wb-set-who b')
    assert.equal(await page.locator('dialog.wb-dialog .wb-set-who b').innerText(), 'Test Person')
    await page.locator('dialog.wb-dialog .wb-set-row:has-text("Menu bar item") button:has-text("Turn on")').click()
    await page.waitForTimeout(200)
    assert.deepEqual((await calls(page, 'request')).map((c) => c[1]), [['menu-bar']])
    const tray = (await calls(page, 'tray')).at(-1)[1]
    assert.ok(tray.icon.startsWith('data:image/png;base64,'))
    assert.ok(tray.menu.some((m) => m.label === 'Search the Knowledge Base'))
    const at = tray.menu.findIndex((m) => m.label === 'Newest Pages')
    const after = tray.menu.slice(at + 1)
    const end = after.findIndex((m) => m.type === 'separator')
    assert.equal((end < 0 ? after : after.slice(0, end)).length, 5, 'the 5 newest pages')
    // With a record, the bundle knows its artifact: the last item opens it on claude.ai.
    const artifact = JSON.parse(await page.evaluate(() => document.getElementById('sk-viewer').textContent)).workbench.artifact
    if (artifact) assert.equal(tray.menu.at(-1).href, artifact)

    // The page stores no name, id or token (FR-5).
    const stored = await page.evaluate(() => Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]))
    for (const [k, v] of stored) assert.doesNotMatch(k + v, /Test Person|u_1|token/i)
    assert.deepEqual(errors, [])
    await context.close()
  })

  test('a denied permission shows Off and a Permissions button (FR-4)', async () => {
    const { page, context } = await open('', { mode: 'app', perms: { shortcuts: 'denied' } })
    await page.waitForTimeout(300)
    assert.equal((await calls(page, 'shortcut')).length, 0)
    await page.locator('.wb-app [aria-label="App settings"]').click()
    const row = page.locator('dialog.wb-dialog .wb-set-row:has-text("Shortcut")')
    await row.locator('button:has-text("Permissions")').waitFor()
    assert.match(await row.innerText(), /Off/)
    await row.locator('button:has-text("Permissions")').click()
    await page.waitForTimeout(100)
    assert.equal((await calls(page, 'manage')).length, 1)
    await context.close()
  })

  test('in the app with no comments: no Comment control, and settings say Comment on claude.ai (FR-10)', async () => {
    const { page, context } = await open('', { mode: 'app', comments: false })
    await page.waitForTimeout(300)
    assert.equal(await page.locator('.wb-app button:has-text("Comment")').isVisible(), false)
    await page.locator('.wb-app [aria-label="App settings"]').click()
    await page.waitForSelector('dialog.wb-dialog[open] .wb-set-sec:has-text("Comments")')
    assert.match(await page.locator('dialog.wb-dialog').innerText(), /Comment on claude\.ai/)
    await context.close()
  })

  test('the Joinery parts follow the dark theme', async () => {
    const { page, context } = await open('', { mode: 'browser', theme: 'dark' })
    assert.equal(await page.locator('.wb-app').evaluate((el) => el.classList.contains('dark')), true)
    await page.evaluate(() => (document.documentElement.dataset.theme = 'light'))
    await page.waitForTimeout(50)
    assert.equal(await page.locator('.wb-app').evaluate((el) => el.classList.contains('dark')), false)
    await context.close()
  })
})
