// The browser steps of ship-bench.mjs: the pending trusted publishers of RubyGems.org and PyPI,
// and the wait for a login. They drive the real forms with Playwright, in a window that you see.
// You log in and do 2FA in that window. On a password check (one password field and no user name
// field), askPassword asks for the password in the terminal, and the script types it in the page.
// The script never stores a password.
//
// The field names come from the source of each site, not from memory:
//
// - RubyGems.org (rubygems/rubygems.org): OIDC::PendingTrustedPublishersController,
//   app/views/oidc/pending_trusted_publishers/{new,index}_view.rb and
//   app/views/components/oidc/trusted_publisher/github_action/form_component.rb. The form posts
//   oidc_pending_trusted_publisher[rubygem_name], [trusted_publisher_type] and
//   [trusted_publisher_attributes][repository_owner|repository_name|workflow_filename|environment].
//   A pending publisher expires 12 hours after it is made. The pages need a recent password
//   check (/session/verify).
// - PyPI (pypi/warehouse): warehouse/templates/manage/account/publishing.html and
//   warehouse/oidc/forms/github.py. The form #pending-github-publisher-form has the fields
//   project_name, owner, repository, workflow_filename and environment. The page asks for the
//   password again (require_reauth).
//
// The publishers of a name that is there already:
//
// - RubyGems.org: OIDC::RubygemTrustedPublishersController and
//   app/views/oidc/rubygem_trusted_publishers/{new,index}_view.rb. The form of
//   /gems/<gem>/trusted_publishers/new posts oidc_rubygem_trusted_publisher[trusted_publisher_type]
//   and [trusted_publisher_attributes][...]. It fills in the GitHub fields from the links of the
//   gem, so the script writes each one. The list shows a dl for each publisher, with the rows
//   "GitHub Repository", "Workflow Filename" and, when there is one, "Environment".
// - PyPI: warehouse/templates/manage/project/publishing.html and the macro oidc_publisher_row of
//   manage/manage_base.html. The form #github-publisher-form of
//   /manage/project/<project>/settings/publishing/ has the fields owner, repository,
//   workflow_filename and environment. The details cell of a row has "Repository:",
//   "Workflow:" and "Environment name:" ("(Any)" when there is no environment).
//
// ship-bench-forms.test.mjs runs each function against local copies of these forms.
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SITE = join(HERE, '..', '..')

export const RUBYGEMS = 'https://rubygems.org'
export const PYPI = 'https://pypi.org'
export const PROFILE = join(homedir(), '.config', 'ember-workbench', 'browser')

const RUBYGEMS_NEW = '/profile/oidc/pending_trusted_publishers/new'
const RUBYGEMS_LIST = '/profile/oidc/pending_trusted_publishers'
const RUBYGEMS_KEY = 'oidc_pending_trusted_publisher'
export const RUBYGEMS_GITHUB = 'OIDC::TrustedPublisher::GitHubAction'
// The pages where you log in, do 2FA or confirm the password. The script waits on them.
export const RUBYGEMS_AUTH = /^\/(sign_in|sign_up|session|multifactor_auth|webauthn|totp|password|settings|users)\b/
const PYPI_PAGE = '/manage/account/publishing/'
export const PYPI_AUTH = /^\/account\/(login|two-factor|reauthenticate|webauthn|recovery-code|verify)/

/** Playwright: from the site tests (_tests/node_modules), else from the global install. */
export function loadPlaywright() {
  const tries = [
    () => createRequire(join(SITE, '_tests', 'package.json'))('@playwright/test'),
    () => createRequire(import.meta.url)('playwright'),
  ]
  for (const load of tries) {
    try {
      return load()
    } catch {
      // try the next one
    }
  }
  throw new Error('no Playwright. Run `npm ci` in _tests/ of joegaudet.github.io, then run this script again.')
}

/**
 * One headed browser with its own profile, so a login stays for the next run. It starts at the
 * first call of page(). channel 'chrome' uses Google Chrome (its passkeys and Touch ID can work);
 * 'chromium' uses the browser of Playwright.
 */
export function lazyBrowser({ channel = 'chrome', profile = PROFILE, log = console.log } = {}) {
  let context = null
  let page = null
  return {
    async page() {
      if (page && !page.isClosed()) return page
      if (!context) {
        const { chromium } = loadPlaywright()
        mkdirSync(profile, { recursive: true })
        const options = { headless: false, viewport: null }
        try {
          context = await chromium.launchPersistentContext(profile, {
            ...options,
            ...(channel === 'chromium' ? {} : { channel }),
          })
        } catch (e) {
          if (channel === 'chromium') throw e
          log(`Could not start ${channel} (${e.message.split('\n')[0]}). The script uses the Chromium of Playwright.`)
          context = await chromium.launchPersistentContext(profile, options)
        }
      }
      page = context.pages()[0] ?? (await context.newPage())
      return page
    },
    async close() {
      await context?.close()
      context = null
      page = null
    },
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** The password field of a password check: one visible password field and no user name field. */
async function passwordCheck(page) {
  const field = page.locator('input[type=password]:visible')
  if ((await field.count().catch(() => 0)) !== 1) return null
  if (await page.locator('input[type=text]:visible, input[type=email]:visible').count().catch(() => 0)) return null
  return field
}

/**
 * Opens url and waits until the element `ready` shows. While the site shows a login, 2FA or
 * password page (`auth` matches its path), the script waits for you. When the site sends the
 * browser to a different page after the login, the script opens url again.
 */
export async function gotoSignedIn(page, url, { ready, auth, site, askPassword, log = console.log, timeout = 20 * 60_000, poll = 1000 }) {
  const target = new URL(url).pathname
  await page.goto(url)
  let told = false
  let lastGoto = Date.now()
  const end = Date.now() + timeout
  while (Date.now() < end) {
    if (await page.locator(ready).first().isVisible().catch(() => false)) return
    const field = askPassword && (await passwordCheck(page))
    if (field) {
      const password = await askPassword(site)
      await Promise.all([page.waitForNavigation().catch(() => {}), field.fill(password).then(() => field.press('Enter'))])
      continue
    }
    const path = new URL(page.url()).pathname
    if (!auth.test(path) && path !== target && Date.now() - lastGoto > 5 * poll) {
      await page.goto(url).catch(() => {})
      lastGoto = Date.now()
      continue
    }
    if (!told) {
      log(`Log in to ${site} in the browser window (2FA, or the password again). The script waits.`)
      await page.bringToFront().catch(() => {})
      told = true
    }
    await sleep(poll)
  }
  throw new Error(`${site}: ${url} did not show its form in ${Math.round(timeout / 60_000)} minutes`)
}

async function failure(page, site, what) {
  const errors = await page
    .locator('[role=alert], .flash, [id^="flash"], .callout-block--danger, [id$="-errors"]')
    .allInnerTexts()
    .catch(() => [])
  const text = errors.map((t) => t.trim()).filter(Boolean).join(' / ')
  const shot = join(tmpdir(), `ship-bench-${Date.now()}.png`)
  await page.screenshot({ path: shot, fullPage: true }).catch(() => {})
  return new Error(`${site} did not save ${what}.${text ? ` It says: ${text}.` : ''} Screenshot: ${shot}`)
}

/** The pending publishers on the RubyGems.org list page: [{ name, expires }]. */
async function rubygemsList(page) {
  return page.$$eval('h2', (heads) =>
    heads.map((h) => {
      const time = h.parentElement?.parentElement?.querySelector('time[datetime]')
      return { name: h.textContent.trim(), expires: time ? time.getAttribute('datetime') : null }
    }),
  )
}

/**
 * Adds a pending trusted publisher on RubyGems.org for a gem that is not there yet. Returns
 * 'exists' when the list has one that is good for 30 minutes or more, else 'added'.
 */
export async function rubygemsAddPending(page, { base = RUBYGEMS, gem, owner, repo, workflow, environment, log = console.log, now = () => Date.now(), ...wait }) {
  const listUrl = `${base}${RUBYGEMS_LIST}`
  await gotoSignedIn(page, listUrl, {
    // The Create button is a GET form since the RubyGems.org redesign (button_to), an <a> before.
    ready: `a[href$="${RUBYGEMS_NEW}"], form[action$="${RUBYGEMS_NEW}"]`, auth: RUBYGEMS_AUTH, site: 'RubyGems.org', log, ...wait,
  })
  const found = (await rubygemsList(page)).find((p) => p.name === gem)
  if (found && (!found.expires || Date.parse(found.expires) - now() > 30 * 60_000)) {
    log(`  ${gem}: a pending publisher is there${found.expires ? ` (until ${found.expires})` : ''}`)
    return 'exists'
  }
  const field = (name) => `[name="${RUBYGEMS_KEY}[${name}]"]`
  const nested = (name) => `[name="${RUBYGEMS_KEY}[trusted_publisher_attributes][${name}]"]`
  await gotoSignedIn(page, `${base}${RUBYGEMS_NEW}`, {
    ready: field('rubygem_name'), auth: RUBYGEMS_AUTH, site: 'RubyGems.org', log, ...wait,
  })
  await page.fill(field('rubygem_name'), gem)
  await page.selectOption(field('trusted_publisher_type'), RUBYGEMS_GITHUB)
  await page.fill(nested('repository_owner'), owner)
  await page.fill(nested('repository_name'), repo)
  await page.fill(nested('workflow_filename'), workflow)
  await page.fill(nested('environment'), environment)
  await Promise.all([
    page.waitForNavigation(),
    page.locator('form', { has: page.locator(field('rubygem_name')) }).locator('[type=submit]').click(),
  ])
  if (!(await rubygemsList(page)).some((p) => p.name === gem)) throw await failure(page, 'RubyGems.org', `the pending publisher of ${gem}`)
  log(`  ${gem}: pending publisher added (${owner}/${repo}, ${workflow}, environment ${environment})`)
  return 'added'
}

/** The rows of the publisher tables on the PyPI page, as lists of cell texts. */
async function pypiRows(page) {
  return page.$$eval('table tr', (rows) => rows.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent.trim())))
}

/**
 * Adds a pending trusted publisher on PyPI for a project that is not there yet. Returns 'exists'
 * when the list has one for this project and repo, else 'added'.
 */
export async function pypiAddPending(page, { base = PYPI, project, owner, repo, workflow, environment, log = console.log, ...wait }) {
  const form = '#pending-github-publisher-form'
  await gotoSignedIn(page, `${base}${PYPI_PAGE}`, { ready: `${form}, .horizontal-tabs`, auth: PYPI_AUTH, site: 'PyPI', log, ...wait })
  // The first cell is the project. The details cell has the repository name and its link.
  const mine = (rows) => rows.find((cells) => cells[0] === project && cells.slice(1).join(' ').includes(repo))
  if (mine(await pypiRows(page))) {
    log(`  ${project}: a pending publisher is there`)
    return 'exists'
  }
  // The page has a tab for each kind of publisher. GitHub is the first one.
  const tab = page.locator('.horizontal-tabs__tabbar button', { hasText: /^\s*GitHub\s*$/ })
  if (await tab.isVisible().catch(() => false)) await tab.click()
  const f = page.locator(form)
  await f.waitFor({ state: 'visible' })
  await f.locator('[name=project_name]').fill(project)
  await f.locator('[name=owner]').fill(owner)
  await f.locator('[name=repository]').fill(repo)
  await f.locator('[name=workflow_filename]').fill(workflow)
  await f.locator('[name=environment]').fill(environment)
  await Promise.all([page.waitForNavigation(), f.locator('[type=submit]').click()])
  if (!mine(await pypiRows(page))) throw await failure(page, 'PyPI', `the pending publisher of ${project}`)
  log(`  ${project}: pending publisher added (${owner}/${repo}, ${workflow}, environment ${environment})`)
  return 'added'
}

const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase()

/** True when a publisher of { repository, workflow, environment } lets this repo publish. */
function covers(p, { owner, repo, workflow, environment }) {
  // A publisher with no environment lets each environment publish.
  return same(p.repository, `${owner}/${repo}`) && same(p.workflow, workflow) && (!p.environment || same(p.environment, environment))
}

/** The trusted publishers of a gem on its RubyGems.org list page. */
async function rubygemsPublishers(page) {
  return page.$$eval('dl', (lists) =>
    lists.map((dl) => {
      const value = (label) => {
        const dt = [...dl.querySelectorAll('dt')].find((d) => d.textContent.trim() === label)
        return dt?.nextElementSibling?.textContent.trim() ?? ''
      }
      return { repository: value('GitHub Repository'), workflow: value('Workflow Filename'), environment: value('Environment') }
    }),
  )
}

/**
 * Adds a trusted publisher to a gem that is on RubyGems.org. You must be an owner of the gem.
 * Returns 'exists' when a publisher of the gem lets this repo, workflow and environment publish,
 * else 'added'.
 */
export async function rubygemsAddTrusted(page, { base = RUBYGEMS, gem, owner, repo, workflow, environment, log = console.log, ...wait }) {
  const listPath = `/gems/${gem}/trusted_publishers`
  const want = { owner, repo, workflow, environment }
  await gotoSignedIn(page, `${base}${listPath}`, {
    ready: `a[href$="${listPath}/new"], form[action$="${listPath}/new"]`, auth: RUBYGEMS_AUTH, site: 'RubyGems.org', log, ...wait,
  })
  if ((await rubygemsPublishers(page)).some((p) => covers(p, want))) {
    log(`  ${gem}: the trusted publisher is there`)
    return 'exists'
  }
  const key = 'oidc_rubygem_trusted_publisher'
  const type = `[name="${key}[trusted_publisher_type]"]`
  const nested = (name) => `[name="${key}[trusted_publisher_attributes][${name}]"]`
  await gotoSignedIn(page, `${base}${listPath}/new`, { ready: type, auth: RUBYGEMS_AUTH, site: 'RubyGems.org', log, ...wait })
  await page.selectOption(type, RUBYGEMS_GITHUB)
  // fill() replaces the values that the form takes from the links of the gem.
  await page.fill(nested('repository_owner'), owner)
  await page.fill(nested('repository_name'), repo)
  await page.fill(nested('workflow_filename'), workflow)
  await page.fill(nested('environment'), environment)
  await Promise.all([page.waitForNavigation(), page.locator('form', { has: page.locator(type) }).locator('[type=submit]').click()])
  if (!(await rubygemsPublishers(page)).some((p) => covers(p, want))) throw await failure(page, 'RubyGems.org', `the trusted publisher of ${gem}`)
  log(`  ${gem}: trusted publisher added (${owner}/${repo}, ${workflow}, environment ${environment})`)
  return 'added'
}

/** The GitHub publishers in the table of a PyPI project page. */
async function pypiPublishers(page) {
  const rows = await page.$$eval('table tr', (trs) => trs.map((tr) => [...tr.querySelectorAll('td')].map((td) => td.innerText)))
  const field = (text, label) => text.match(new RegExp(`${label}:\\s*(\\S+)`, 'i'))?.[1] ?? ''
  return rows
    .filter((cells) => cells[0]?.trim() === 'GitHub')
    .map((cells) => {
      const text = cells[1] ?? ''
      const environment = field(text, 'Environment name')
      return { repository: field(text, 'Repository'), workflow: field(text, 'Workflow'), environment: /^\(any\)$/i.test(environment) ? '' : environment }
    })
}

/**
 * Adds a trusted publisher to a project that is on PyPI. You must be an owner of the project.
 * Returns 'exists' when a publisher of the project lets this repo, workflow and environment
 * publish, else 'added'.
 */
export async function pypiAddTrusted(page, { base = PYPI, project, owner, repo, workflow, environment, log = console.log, ...wait }) {
  const form = '#github-publisher-form'
  const want = { owner, repo, workflow, environment }
  await gotoSignedIn(page, `${base}/manage/project/${project}/settings/publishing/`, {
    ready: `${form}, .horizontal-tabs`, auth: PYPI_AUTH, site: 'PyPI', log, ...wait,
  })
  if ((await pypiPublishers(page)).some((p) => covers(p, want))) {
    log(`  ${project}: the trusted publisher is there`)
    return 'exists'
  }
  const tab = page.locator('.horizontal-tabs__tabbar button', { hasText: /^\s*GitHub\s*$/ })
  if (await tab.isVisible().catch(() => false)) await tab.click()
  const f = page.locator(form)
  await f.waitFor({ state: 'visible' })
  await f.locator('[name=owner]').fill(owner)
  await f.locator('[name=repository]').fill(repo)
  await f.locator('[name=workflow_filename]').fill(workflow)
  await f.locator('[name=environment]').fill(environment)
  await Promise.all([page.waitForNavigation(), f.locator('[type=submit]').click()])
  if (!(await pypiPublishers(page)).some((p) => covers(p, want))) throw await failure(page, 'PyPI', `the trusted publisher of ${project}`)
  log(`  ${project}: trusted publisher added (${owner}/${repo}, ${workflow}, environment ${environment})`)
  return 'added'
}
