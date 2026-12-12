// Runs the browser steps of ship-bench.mjs against local copies of the RubyGems.org and PyPI
// forms, in headless Chromium. The copies keep the field names, the ids and the login redirects of
// the real pages (see the source list at the top of ship-bench-forms.mjs).
//
//   node --test ember-workbench/_release/ship-bench-forms.test.mjs
//
// It needs Playwright: `npm ci` in _tests/. SHIP_BENCH_CHROMIUM sets the path of the browser.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { after, before, beforeEach, describe, it } from 'node:test'
import {
  gotoSignedIn,
  loadPlaywright,
  pypiAddPending,
  pypiAddTrusted,
  RUBYGEMS_AUTH,
  RUBYGEMS_GITHUB,
  rubygemsAddPending,
  rubygemsAddTrusted,
} from './ship-bench-forms.mjs'

const quiet = () => {}
const fast = { poll: 20, timeout: 15_000, log: quiet }
const KEY = 'oidc_pending_trusted_publisher'

let browser
let page
before(async () => {
  const { chromium } = loadPlaywright()
  browser = await chromium.launch({ headless: true, executablePath: process.env.SHIP_BENCH_CHROMIUM || undefined })
})
after(async () => browser?.close())
beforeEach(async () => {
  await page?.close()
  page = await browser.newPage()
})

/** A local site: routes(req, body, state) answers [status, html, location?]. */
async function site(routes, state) {
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      const [status, html, location] = routes(req, new URLSearchParams(body), state)
      res.writeHead(status, { 'content-type': 'text/html', ...(location ? { location } : {}) })
      res.end(html ?? '')
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { base: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }
}

const html = (body) => `<!doctype html><html><body>${body}</body></html>`

// ---- RubyGems.org ----

// The new form, as the Phlex views render it: form_with(model:), then fields_for :trusted_publisher.
function rubygemsNew(flash = '') {
  const field = (name) =>
    `<div class="py-4"><label for="${KEY}_trusted_publisher_attributes_${name}">${name}</label>` +
    `<input autocomplete="off" type="text" name="${KEY}[trusted_publisher_attributes][${name}]" ` +
    `id="${KEY}_trusted_publisher_attributes_${name}"></div>`
  return html(`${flash}
    <h1>Create a pending trusted publisher</h1>
    <form action="/profile/oidc/pending_trusted_publishers" accept-charset="UTF-8" method="post">
      <input type="hidden" name="authenticity_token" value="t0k3n">
      <div class="py-4"><label for="${KEY}_rubygem_name">Gem name</label>
        <input autocomplete="off" type="text" name="${KEY}[rubygem_name]" id="${KEY}_rubygem_name"></div>
      <div class="py-4"><label for="${KEY}_trusted_publisher_type">Trusted publisher type</label>
        <select name="${KEY}[trusted_publisher_type]" id="${KEY}_trusted_publisher_type">
          <option value="OIDC::TrustedPublisher::GitLab">GitLab</option>
          <option value="${RUBYGEMS_GITHUB}">GitHub Actions</option>
        </select></div>
      ${['repository_owner', 'repository_name', 'workflow_filename', 'environment', 'workflow_repository_owner', 'workflow_repository_name'].map(field).join('')}
      <input type="submit" name="commit" value="Create Pending trusted publisher">
    </form>`)
}

// The list: the Create button is a GET form (ButtonComponent with a path uses button_to). Then an h2 with the gem name, then the expiry in a time tag, for each pending publisher.
function rubygemsList(state) {
  const rows = state.pending.map((p) => `
    <div class="py-6"><div class="flex"><h2>${p.name}</h2>
      <form method="post" action="/profile/oidc/pending_trusted_publishers/1"><button>Delete</button></form></div>
      <p>GitHub Actions · Valid for <time datetime="${p.expires}">about 12 hours</time></p></div>`)
  return html(`<h1>Pending trusted publishers</h1>
    <div><form class="button_to" method="get" action="/profile/oidc/pending_trusted_publishers/new"><button type="submit">Create</button></form></div>${rows.join('')}`)
}

/** The login and the password check of RubyGems.org: a response, or null when the page is not one of them. */
function rubygemsAuth(req, body, state) {
  const path = new URL(req.url, 'http://x').pathname
  if (path === '/sign_in') return [200, html('<form method="post" action="/session"><input type="text" name="session[who]"><input type="password" name="session[password]"><button id="login">Log in</button></form>')]
  if (path === '/session' && req.method === 'POST') { state.signedIn = true; return [302, '', '/dashboard'] }
  if (path === '/dashboard') return [200, html('<h1>Dashboard</h1>')]
  if (path === '/session/verify') {
    return [200, html('<form method="post" action="/session/authenticate"><label for="verify_password_password">Password</label>' +
      '<input type="password" name="verify_password[password]" id="verify_password_password" autocomplete="current-password">' +
      '<button id="verify">Confirm</button></form>')]
  }
  if (path === '/session/authenticate') {
    state.password = body.get('verify_password[password]')
    if (state.want && state.password !== state.want) return [302, '', '/session/verify']
    state.verified = true
    return [302, '', state.redirect]
  }
  return null
}

/** The other pages need the login, then a recent password check. */
function rubygemsGate(req, state) {
  const path = new URL(req.url, 'http://x').pathname
  if (!state.signedIn) return [302, '', '/sign_in']
  if (!state.verified) { state.redirect = path; return [302, '', '/session/verify'] }
  return null
}

function rubygems(req, body, state) {
  const path = new URL(req.url, 'http://x').pathname
  const auth = rubygemsAuth(req, body, state)
  if (auth) return auth
  if (!path.startsWith('/profile/')) return [404, html('not found')]
  const gate = rubygemsGate(req, state)
  if (gate) return gate
  if (path.endsWith('/new')) return [200, rubygemsNew()]
  if (req.method === 'POST') {
    state.posts.push(Object.fromEntries(body))
    if (!body.get(`${KEY}[trusted_publisher_attributes][repository_owner]`)) {
      return [422, rubygemsNew('<div id="flash_error">Repository owner can\'t be blank</div>')]
    }
    state.pending.push({ name: body.get(`${KEY}[rubygem_name]`), expires: new Date(Date.now() + 12 * 3600_000).toISOString() })
    return [302, '', '/profile/oidc/pending_trusted_publishers']
  }
  return [200, rubygemsList(state)]
}

const gem = { owner: 'joegaudet', repo: 'dovetail', workflow: 'release.yml', environment: 'release' }

describe('rubygemsAddPending', () => {
  it('asks for the password in the terminal and types it on the password check', async () => {
    const state = { signedIn: true, verified: false, pending: [], posts: [] }
    const s = await site(rubygems, state)
    const asked = []
    const askPassword = async (name) => { asked.push(name); return 's3cret' }
    try {
      assert.equal(await rubygemsAddPending(page, { base: s.base, gem: 'dovetail', ...gem, ...fast, askPassword }), 'added')
      assert.deepEqual(asked, ['RubyGems.org'])
      assert.equal(state.password, 's3cret')
    } finally { s.close() }
  })

  it('asks again when the password is wrong', async () => {
    const state = { signedIn: true, verified: false, want: 'right', pending: [], posts: [] }
    const s = await site(rubygems, state)
    const answers = ['wrong', 'right']
    const askPassword = async () => answers.shift()
    try {
      assert.equal(await rubygemsAddPending(page, { base: s.base, gem: 'dovetail', ...gem, ...fast, askPassword }), 'added')
      assert.equal(answers.length, 0)
    } finally { s.close() }
  })

  it('does not ask on a sign-in page, where you type the user name too', async () => {
    const state = { signedIn: false, verified: true, pending: [], posts: [] }
    const s = await site(rubygems, state)
    let asked = 0
    try {
      const done = rubygemsAddPending(page, { base: s.base, gem: 'dovetail', ...gem, ...fast, askPassword: async () => { asked += 1; return 'x' } })
      await page.waitForURL('**/sign_in')
      await page.click('#login')
      assert.equal(await done, 'added')
      assert.equal(asked, 0)
    } finally { s.close() }
  })

  it('waits for the login and the password check, then posts the GitHub Actions form', async () => {
    const state = { signedIn: false, verified: false, pending: [], posts: [] }
    const s = await site(rubygems, state)
    try {
      const done = rubygemsAddPending(page, { base: s.base, gem: 'dovetail', ...gem, ...fast })
      await page.waitForURL('**/sign_in')
      await page.click('#login')
      await page.waitForURL('**/session/verify')
      await page.click('#verify')
      assert.equal(await done, 'added')
      assert.equal(state.posts.length, 1)
      assert.deepEqual(state.posts[0], {
        authenticity_token: 't0k3n',
        [`${KEY}[rubygem_name]`]: 'dovetail',
        [`${KEY}[trusted_publisher_type]`]: RUBYGEMS_GITHUB,
        [`${KEY}[trusted_publisher_attributes][repository_owner]`]: 'joegaudet',
        [`${KEY}[trusted_publisher_attributes][repository_name]`]: 'dovetail',
        [`${KEY}[trusted_publisher_attributes][workflow_filename]`]: 'release.yml',
        [`${KEY}[trusted_publisher_attributes][environment]`]: 'release',
        [`${KEY}[trusted_publisher_attributes][workflow_repository_owner]`]: '',
        [`${KEY}[trusted_publisher_attributes][workflow_repository_name]`]: '',
        commit: 'Create Pending trusted publisher',
      })
    } finally { s.close() }
  })

  it('posts nothing when a pending publisher of the gem is good for more than 30 minutes', async () => {
    const expires = new Date(Date.now() + 6 * 3600_000).toISOString()
    const state = { signedIn: true, verified: true, pending: [{ name: 'dovetail', expires }], posts: [] }
    const s = await site(rubygems, state)
    try {
      assert.equal(await rubygemsAddPending(page, { base: s.base, gem: 'dovetail', ...gem, ...fast }), 'exists')
      assert.equal(state.posts.length, 0)
    } finally { s.close() }
  })

  it('adds a new one when the pending publisher expires in less than 30 minutes', async () => {
    const expires = new Date(Date.now() + 10 * 60_000).toISOString()
    const state = { signedIn: true, verified: true, pending: [{ name: 'dovetail', expires }], posts: [] }
    const s = await site(rubygems, state)
    try {
      assert.equal(await rubygemsAddPending(page, { base: s.base, gem: 'dovetail', ...gem, ...fast }), 'added')
      assert.equal(state.posts.length, 1)
    } finally { s.close() }
  })

  it('stops with the message of the site when the form does not save', async () => {
    const state = { signedIn: true, verified: true, pending: [], posts: [] }
    const s = await site(rubygems, state)
    try {
      await assert.rejects(
        rubygemsAddPending(page, { base: s.base, gem: 'dovetail', ...gem, owner: '', ...fast }),
        /RubyGems\.org did not save the pending publisher of dovetail\. It says: Repository owner can't be blank/,
      )
    } finally { s.close() }
  })
})

// The trusted publishers of a gem that is on RubyGems.org (OIDC::RubygemTrustedPublishersController).
const GEM_KEY = 'oidc_rubygem_trusted_publisher'

// The new form prefills the GitHub fields from the links of the gem, and has no gem name field.
function gemNew(gemName, flash = '') {
  const prefill = { repository_owner: 'someone', repository_name: 'old-repo', workflow_filename: 'push.yml' }
  const field = (name) =>
    `<div class="py-4"><label for="${GEM_KEY}_trusted_publisher_attributes_${name}">${name}</label>` +
    `<input autocomplete="off" type="text" value="${prefill[name] ?? ''}" name="${GEM_KEY}[trusted_publisher_attributes][${name}]" ` +
    `id="${GEM_KEY}_trusted_publisher_attributes_${name}"></div>`
  return html(`${flash}
    <h1>Create a trusted publisher</h1>
    <form action="/gems/${gemName}/trusted_publishers" accept-charset="UTF-8" method="post">
      <input type="hidden" name="authenticity_token" value="t0k3n">
      <div class="py-4"><label for="${GEM_KEY}_trusted_publisher_type">Trusted publisher type</label>
        <select name="${GEM_KEY}[trusted_publisher_type]" id="${GEM_KEY}_trusted_publisher_type">
          <option value="${RUBYGEMS_GITHUB}">GitHub Actions</option>
        </select></div>
      ${['repository_owner', 'repository_name', 'workflow_filename', 'environment', 'workflow_repository_owner', 'workflow_repository_name'].map(field).join('')}
      <input type="submit" name="commit" value="Create Rubygem trusted publisher">
    </form>`)
}

// The list: an h2 and a delete button for each publisher, then a dl of TableComponent. The
// Environment row is there only when the publisher names an environment.
function gemList(gemName, state) {
  const row = (label, value) => `<div><dt>${label}</dt><dd class="mt-0.5"><code>${value}</code></dd></div>`
  const sections = state.publishers.map((p) => `
    <div class="py-6"><div class="flex"><h2>GitHub Actions</h2>
      <form class="button_to" method="post" action="/gems/${gemName}/trusted_publishers/1"><button>Delete</button></form></div>
      <dl>${row('GitHub Repository', p.repository)}${row('Workflow Filename', p.workflow)}${p.environment ? row('Environment', p.environment) : ''}</dl></div>`)
  return html(`<h1>Trusted publishers</h1>
    <div><form class="button_to" method="get" action="/gems/${gemName}/trusted_publishers/new"><button type="submit">Create</button></form></div>
    <div class="divide-y">${sections.join('')}</div>`)
}

function rubygemsGem(req, body, state) {
  const path = new URL(req.url, 'http://x').pathname
  const auth = rubygemsAuth(req, body, state)
  if (auth) return auth
  const m = path.match(/^\/gems\/([^/]+)\/trusted_publishers(\/new)?$/)
  if (!m) return [404, html('not found')]
  const gate = rubygemsGate(req, state)
  if (gate) return gate
  if (m[2]) return [200, gemNew(m[1])]
  if (req.method === 'POST') {
    state.posts.push(Object.fromEntries(body))
    const value = (name) => body.get(`${GEM_KEY}[trusted_publisher_attributes][${name}]`)
    if (!value('repository_owner')) return [422, gemNew(m[1], '<div id="flash_error">Repository owner can\'t be blank</div>')]
    state.publishers.push({ repository: `${value('repository_owner')}/${value('repository_name')}`, workflow: value('workflow_filename'), environment: value('environment') })
    return [302, '', `/gems/${m[1]}/trusted_publishers`]
  }
  return [200, gemList(m[1], state)]
}

describe('rubygemsAddTrusted', () => {
  it('waits for the password check, then posts the GitHub Actions form over the values that the form fills in', async () => {
    const state = { signedIn: true, verified: false, publishers: [], posts: [] }
    const s = await site(rubygemsGem, state)
    try {
      assert.equal(await rubygemsAddTrusted(page, { base: s.base, gem: 'scribe-rails', ...gem, repo: 'scribe', ...fast, askPassword: async () => 'pw' }), 'added')
      assert.equal(state.password, 'pw')
      assert.deepEqual(state.posts, [{
        authenticity_token: 't0k3n',
        [`${GEM_KEY}[trusted_publisher_type]`]: RUBYGEMS_GITHUB,
        [`${GEM_KEY}[trusted_publisher_attributes][repository_owner]`]: 'joegaudet',
        [`${GEM_KEY}[trusted_publisher_attributes][repository_name]`]: 'scribe',
        [`${GEM_KEY}[trusted_publisher_attributes][workflow_filename]`]: 'release.yml',
        [`${GEM_KEY}[trusted_publisher_attributes][environment]`]: 'release',
        [`${GEM_KEY}[trusted_publisher_attributes][workflow_repository_owner]`]: '',
        [`${GEM_KEY}[trusted_publisher_attributes][workflow_repository_name]`]: '',
        commit: 'Create Rubygem trusted publisher',
      }])
    } finally { s.close() }
  })

  it('posts nothing when the gem has this publisher', async () => {
    const publishers = [{ repository: 'joegaudet/scribe', workflow: 'release.yml', environment: 'release' }]
    const state = { signedIn: true, verified: true, publishers, posts: [] }
    const s = await site(rubygemsGem, state)
    try {
      assert.equal(await rubygemsAddTrusted(page, { base: s.base, gem: 'scribe-rails', ...gem, repo: 'scribe', ...fast }), 'exists')
      assert.equal(state.posts.length, 0)
    } finally { s.close() }
  })

  it('takes a publisher of the repo with no environment: it allows each environment', async () => {
    const publishers = [{ repository: 'JoeGaudet/scribe', workflow: 'release.yml', environment: '' }]
    const state = { signedIn: true, verified: true, publishers, posts: [] }
    const s = await site(rubygemsGem, state)
    try {
      assert.equal(await rubygemsAddTrusted(page, { base: s.base, gem: 'scribe-rails', ...gem, repo: 'scribe', ...fast }), 'exists')
    } finally { s.close() }
  })

  it('adds one when the publishers of the gem name a different repo, workflow or environment', async () => {
    const publishers = [
      { repository: 'joegaudet/scribe-old', workflow: 'release.yml', environment: 'release' },
      { repository: 'joegaudet/scribe', workflow: 'publish.yml', environment: 'release' },
      { repository: 'joegaudet/scribe', workflow: 'release.yml', environment: 'gems' },
    ]
    const state = { signedIn: true, verified: true, publishers, posts: [] }
    const s = await site(rubygemsGem, state)
    try {
      assert.equal(await rubygemsAddTrusted(page, { base: s.base, gem: 'scribe-rails', ...gem, repo: 'scribe', ...fast }), 'added')
      assert.equal(state.posts.length, 1)
    } finally { s.close() }
  })

  it('stops with the message of the site when the form does not save', async () => {
    const state = { signedIn: true, verified: true, publishers: [], posts: [] }
    const s = await site(rubygemsGem, state)
    try {
      await assert.rejects(
        rubygemsAddTrusted(page, { base: s.base, gem: 'scribe-rails', ...gem, owner: '', repo: 'scribe', ...fast }),
        /RubyGems\.org did not save the trusted publisher of scribe-rails\. It says: Repository owner can't be blank/,
      )
    } finally { s.close() }
  })
})

describe('gotoSignedIn', () => {
  it('stops after the time limit when the form never shows', async () => {
    const s = await site(() => [200, html('<h1>Maintenance</h1>')], {})
    try {
      await assert.rejects(
        gotoSignedIn(page, `${s.base}/profile/x`, { ready: '#nothing', auth: RUBYGEMS_AUTH, site: 'RubyGems.org', poll: 20, timeout: 300, log: quiet }),
        /RubyGems\.org: .*\/profile\/x did not show its form in 0 minutes/,
      )
    } finally { s.close() }
  })
})

// ---- PyPI ----

// One form for each kind of publisher, in tabs. The forms have the same field names, so the
// script must fill only the GitHub form.
function pypiForm(id, fields) {
  return `<form id="${id}" method="post" action="/manage/account/publishing/#errors">
    <input name="csrf_token" type="hidden" value="c5rf">
    ${fields.map((f) => `<input name="${f}" id="${f}" type="text"><div id="${f}-errors"></div>`).join('')}
    <input type="submit" value="Add"></form>`
}

function pypiPage(state, errors = '') {
  const rows = state.pending.map((p) => `<tr><td scope="row">${p.project_name}</td><td scope="row">GitHub</td>
    <td scope="row"><small><b>Repository:</b> <a href="https://github.com/${p.owner}/${p.repository}">${p.repository}</a><br>
    <b>Workflow:</b> ${p.workflow_filename}<br><b>Environment name:</b> ${p.environment}</small></td><td></td></tr>`)
  const github = pypiForm('pending-github-publisher-form', ['project_name', 'owner', 'repository', 'workflow_filename', 'environment'])
    .replace('<div id="owner-errors"></div>', `<div id="owner-errors">${errors}</div>`)
  return html(`<style>.is-hidden { display: none }</style>
    <h3>Pending publishers</h3>
    ${rows.length ? `<table class="table table--publisher-list"><tbody>${rows.join('')}</tbody></table>` : '<p>No pending publishers</p>'}
    <div class="horizontal-tabs">
      <div class="horizontal-tabs__tabbar">
        <button class="tab">GitHub</button><button class="tab">GitLab</button>
      </div>
      <div class="horizontal-tabs__tabcontent is-hidden">${github}</div>
      <div class="horizontal-tabs__tabcontent is-hidden">${pypiForm('pending-gitlab-publisher-form', ['project_name', 'namespace', 'project', 'workflow_filepath', 'environment'])}</div>
    </div>
    <script>
      const tabs = [...document.querySelectorAll('.tab')]
      const panels = [...document.querySelectorAll('.horizontal-tabs__tabcontent')]
      tabs.forEach((tab, i) => tab.addEventListener('click', () => panels.forEach((p, j) => p.classList.toggle('is-hidden', i !== j))))
    </script>`)
}

/** The login of PyPI, and the password check (require_reauth) of the page `page`. */
function pypiAuth(req, body, state, page) {
  const url = new URL(req.url, 'http://x')
  if (url.pathname === '/account/login/') {
    if (req.method === 'POST') { state.signedIn = true; return [303, '', url.searchParams.get('next')] }
    return [200, html(`<form method="post" action="${url.pathname}${url.search}"><button id="login">Log in</button></form>`)]
  }
  if (url.pathname === '/account/reauthenticate/') {
    state.password = body.get('password')
    state.reauthed = true
    return [303, '', page]
  }
  if (url.pathname !== page) return [404, html('not found')]
  if (!state.signedIn) return [303, '', `/account/login/?next=${encodeURIComponent(url.pathname)}`]
  if (!state.reauthed) {
    return [200, html('<h1>Confirm password to continue</h1><form method="post" action="/account/reauthenticate/"><input type="hidden" name="username" value="joegaudet"><input type="password" name="password" id="password"><button id="reauth">Confirm</button></form>')]
  }
  return null
}

function pypi(req, body, state) {
  const auth = pypiAuth(req, body, state, '/manage/account/publishing/')
  if (auth) return auth
  if (req.method === 'POST') {
    state.posts.push(Object.fromEntries(body))
    if (body.get('owner') !== 'joegaudet') return [200, pypiPage(state, '<ul class="form-errors"><li>Unknown GitHub user or organization.</li></ul>')]
    state.pending.push(Object.fromEntries(body))
    return [303, '', '/manage/account/publishing/']
  }
  return [200, pypiPage(state)]
}

const wheel = { project: 'foreman-fastapi', owner: 'joegaudet', repo: 'foreman', workflow: 'release.yml', environment: 'release' }

describe('pypiAddPending', () => {
  it('asks for the password in the terminal and types it on the password check', async () => {
    const state = { signedIn: true, reauthed: false, pending: [], posts: [] }
    const s = await site(pypi, state)
    try {
      assert.equal(await pypiAddPending(page, { base: s.base, ...wheel, ...fast, askPassword: async () => 'pypi-pw' }), 'added')
      assert.equal(state.password, 'pypi-pw')
    } finally { s.close() }
  })

  it('waits for the login and the password, then posts only the GitHub form', async () => {
    const state = { signedIn: false, reauthed: false, pending: [], posts: [] }
    const s = await site(pypi, state)
    try {
      const done = pypiAddPending(page, { base: s.base, ...wheel, ...fast })
      await page.waitForURL('**/account/login/**')
      await page.click('#login')
      await page.locator('#reauth').click()
      assert.equal(await done, 'added')
      assert.deepEqual(state.posts, [{
        csrf_token: 'c5rf', project_name: 'foreman-fastapi', owner: 'joegaudet', repository: 'foreman',
        workflow_filename: 'release.yml', environment: 'release',
      }])
    } finally { s.close() }
  })

  it('posts nothing when the project has a pending publisher of this repo', async () => {
    const pending = [{ project_name: 'foreman-fastapi', owner: 'joegaudet', repository: 'foreman', workflow_filename: 'release.yml', environment: 'release' }]
    const state = { signedIn: true, reauthed: true, pending, posts: [] }
    const s = await site(pypi, state)
    try {
      assert.equal(await pypiAddPending(page, { base: s.base, ...wheel, ...fast }), 'exists')
      assert.equal(state.posts.length, 0)
    } finally { s.close() }
  })

  it('adds one when the pending publisher of the project names a different repo', async () => {
    const pending = [{ project_name: 'foreman-fastapi', owner: 'joegaudet', repository: 'scribe', workflow_filename: 'release.yml', environment: 'release' }]
    const state = { signedIn: true, reauthed: true, pending, posts: [] }
    const s = await site(pypi, state)
    try {
      assert.equal(await pypiAddPending(page, { base: s.base, ...wheel, ...fast }), 'added')
      assert.equal(state.posts.length, 1)
    } finally { s.close() }
  })

  it('stops with the message of the form when PyPI refuses it', async () => {
    const state = { signedIn: true, reauthed: true, pending: [], posts: [] }
    const s = await site(pypi, state)
    try {
      await assert.rejects(
        pypiAddPending(page, { base: s.base, ...wheel, owner: 'nobody', ...fast }),
        /PyPI did not save the pending publisher of foreman-fastapi\. It says: Unknown GitHub user or organization\./,
      )
    } finally { s.close() }
  })
})

// ---- PyPI: the publishers of a project that is on PyPI ----

// The page of the project (manage/project/publishing.html): the table of oidc_publisher_row, with
// no project cell, then the GitHub form with no project_name field.
function pypiProjectPage(project, state, errors = '') {
  const rows = state.publishers.map((p) => `<tr><td scope="row">GitHub</td>
    <td scope="row"><small><b>Repository:</b> <a href="https://github.com/${p.owner}/${p.repository}">${p.owner}/${p.repository}</a>
    <br><b>Workflow:</b> ${p.workflow_filename}
    <br><b>Environment name:</b> ${p.environment ? p.environment : '<i>(Any)</i>'}</small></td>
    <td><form method="post"><button>Remove</button></form></td></tr>`)
  const github = pypiForm('github-publisher-form', ['owner', 'repository', 'workflow_filename', 'environment'])
    .replace('/manage/account/publishing/', `/manage/project/${project}/settings/publishing/`)
    .replace('<div id="owner-errors"></div>', `<div id="owner-errors">${errors}</div>`)
  return html(`<style>.is-hidden { display: none }</style>
    <h2>Manage current publishers</h2>
    ${rows.length ? `<table class="table table--publisher-list"><tbody>${rows.join('')}</tbody></table>` : '<p>No publishers are currently configured.</p>'}
    <h2>Add a new publisher</h2>
    <div class="horizontal-tabs">
      <div class="horizontal-tabs__tabbar"><button class="tab">GitHub</button><button class="tab">GitLab</button></div>
      <div class="horizontal-tabs__tabcontent is-hidden">${github}</div>
      <div class="horizontal-tabs__tabcontent is-hidden">${pypiForm('gitlab-publisher-form', ['namespace', 'project', 'workflow_filepath', 'environment'])}</div>
    </div>
    <script>
      const tabs = [...document.querySelectorAll('.tab')]
      const panels = [...document.querySelectorAll('.horizontal-tabs__tabcontent')]
      tabs.forEach((tab, i) => tab.addEventListener('click', () => panels.forEach((p, j) => p.classList.toggle('is-hidden', i !== j))))
    </script>`)
}

function pypiProject(req, body, state) {
  const page = `/manage/project/${state.project}/settings/publishing/`
  const auth = pypiAuth(req, body, state, page)
  if (auth) return auth
  if (req.method === 'POST') {
    state.posts.push(Object.fromEntries(body))
    if (body.get('owner') !== 'joegaudet') return [200, pypiProjectPage(state.project, state, '<ul class="form-errors"><li>Unknown GitHub user or organization.</li></ul>')]
    state.publishers.push(Object.fromEntries(body))
    return [303, '', page]
  }
  return [200, pypiProjectPage(state.project, state)]
}

const project = { project: 'scribe-django', owner: 'joegaudet', repo: 'scribe', workflow: 'release.yml', environment: 'release' }
const publisher = (repository, environment = 'release', workflow = 'release.yml') =>
  ({ owner: 'joegaudet', repository, workflow_filename: workflow, environment })

describe('pypiAddTrusted', () => {
  it('waits for the login and the password, then posts only the GitHub form', async () => {
    const state = { project: 'scribe-django', signedIn: false, reauthed: false, publishers: [], posts: [] }
    const s = await site(pypiProject, state)
    try {
      const done = pypiAddTrusted(page, { base: s.base, ...project, ...fast, askPassword: async () => 'pypi-pw' })
      await page.waitForURL('**/account/login/**')
      await page.click('#login')
      assert.equal(await done, 'added')
      assert.equal(state.password, 'pypi-pw')
      assert.deepEqual(state.posts, [{ csrf_token: 'c5rf', owner: 'joegaudet', repository: 'scribe', workflow_filename: 'release.yml', environment: 'release' }])
    } finally { s.close() }
  })

  it('posts nothing when the project has this publisher, or one of the repo for each environment', async () => {
    for (const environment of ['release', '']) {
      const state = { project: 'scribe-django', signedIn: true, reauthed: true, publishers: [publisher('scribe', environment)], posts: [] }
      const s = await site(pypiProject, state)
      try {
        assert.equal(await pypiAddTrusted(page, { base: s.base, ...project, ...fast }), 'exists')
        assert.equal(state.posts.length, 0)
      } finally { s.close() }
    }
  })

  it('adds one when the publishers of the project name a different repo, workflow or environment', async () => {
    const publishers = [publisher('scribe-old'), publisher('scribe', 'pypi'), publisher('scribe', 'release', 'publish.yml')]
    const state = { project: 'scribe-django', signedIn: true, reauthed: true, publishers, posts: [] }
    const s = await site(pypiProject, state)
    try {
      assert.equal(await pypiAddTrusted(page, { base: s.base, ...project, ...fast }), 'added')
      assert.equal(state.posts.length, 1)
    } finally { s.close() }
  })

  it('stops with the message of the form when PyPI refuses it', async () => {
    const state = { project: 'scribe-django', signedIn: true, reauthed: true, publishers: [], posts: [] }
    const s = await site(pypiProject, state)
    try {
      await assert.rejects(
        pypiAddTrusted(page, { base: s.base, ...project, owner: 'nobody', ...fast }),
        /PyPI did not save the trusted publisher of scribe-django\. It says: Unknown GitHub user or organization\./,
      )
    } finally { s.close() }
  })
})
