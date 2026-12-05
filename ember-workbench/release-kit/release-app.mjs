#!/usr/bin/env node
//
// Make the release App of the Ember Workbench, install it, and save it in each Workbench repo.
// With the App, the version job opens the version PR, and the Run workflow button pushes the tag,
// so a release needs no laptop. Run it in your own terminal:
//
//   node ember-workbench/release-kit/release-app.mjs           # make, install and save the App
//   node ember-workbench/release-kit/release-app.mjs --check   # show what is missing
//
// A Chrome window opens on github.com. Log in there if GitHub asks. Click "Create GitHub App",
// then choose "All repositories" (or the Workbench repos) and click "Install". The script does the
// rest. It keeps the App in ~/.config/ember-workbench/ (release-app.json, release-app.pem, mode
// 600), so a second run only saves it again. Each repo gets the variable RELEASE_APP_CLIENT_ID and
// the secret RELEASE_APP_PRIVATE_KEY. The key goes to gh on stdin; it is never in an argument.
import { spawnSync } from 'node:child_process'
import { createSign, randomBytes } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import { targetRepos } from './token.mjs'

const OWNER = 'joegaudet'
const KIT = dirname(fileURLToPath(import.meta.url))
const CONFIG = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'ember-workbench')
const APP_FILE = join(CONFIG, 'release-app.json')
const PEM_FILE = join(CONFIG, 'release-app.pem')
// The browser profile of the oss-release skill, so one login works for both.
const PROFILE = join(homedir(), '.cache', 'oss-release-npm-browser')
const API = 'https://api.github.com'

/** The App: it opens the version PR and pushes tags. No webhook, not public. */
export const manifest = redirectUrl => ({
  name: 'Ember Workbench Release',
  url: 'https://joegaudet.com/ember-workbench/',
  hook_attributes: { url: 'https://joegaudet.com/ember-workbench/', active: false },
  redirect_url: redirectUrl,
  public: false,
  default_permissions: { contents: 'write', pull_requests: 'write' },
  default_events: [],
})

const escape = text => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** A page that posts the manifest to GitHub as soon as it loads. */
export const manifestPage = (m, state) => `<!doctype html><meta charset="utf-8"><title>Release App</title>
<form id="f" action="https://github.com/settings/apps/new?state=${state}" method="post">
<input type="hidden" name="manifest" value="${escape(JSON.stringify(m))}"></form>
<script>document.getElementById('f').submit()</script>`

/** A JWT for the App API: RS256, issuer = client ID, valid for 9 minutes from 60 s ago. */
export function appJwt({ clientId, pem, now = Math.floor(Date.now() / 1000) }) {
  const part = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iat: now - 60, exp: now + 480, iss: clientId })}`
  return `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(pem, 'base64url')}`
}

/** The gh commands that save the App in one repo. The secret command reads the key on stdin. */
export const saveCommands = (repo, clientId) => [
  ['variable', 'set', 'RELEASE_APP_CLIENT_ID', '--body', clientId, '--repo', repo],
  ['secret', 'set', 'RELEASE_APP_PRIVATE_KEY', '--repo', repo],
]

async function api(path, { jwt, token, method = 'GET', body } = {}) {
  const auth = jwt ? `Bearer ${jwt}` : token ? `token ${token}` : undefined
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Accept: 'application/vnd.github+json', ...(auth && { Authorization: auth }) },
    body: body && JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
  return res.json()
}

async function browser() {
  const roots = [process.cwd(), join(KIT, '../../_tests')]
  for (const root of roots) {
    const require = createRequire(join(root, 'package.json'))
    for (const name of ['playwright-core', 'playwright', '@playwright/test']) {
      try {
        const m = await import(pathToFileURL(require.resolve(name)).href)
        const chromium = m.chromium ?? m.default?.chromium
        if (chromium) return chromium.launchPersistentContext(PROFILE, { headless: false, channel: 'chrome', viewport: null })
      } catch {}
    }
  }
  throw new Error('no Playwright: run `npm ci` in _tests/ of joegaudet.github.io')
}

// Makes the App through the manifest flow, and keeps it in ~/.config/ember-workbench/.
async function createApp(page) {
  const state = randomBytes(16).toString('hex')
  let done
  const code = new Promise(resolve => (done = resolve))
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/done' && url.searchParams.get('state') === state) {
      done(url.searchParams.get('code'))
      res.end('The release App is made. Go back to the terminal.')
    } else {
      res.setHeader('content-type', 'text/html')
      res.end(manifestPage(manifest(`http://localhost:${server.address().port}/done`), state))
    }
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  console.log('In the Chrome window: log in to GitHub if it asks, then click "Create GitHub App".')
  await page.goto(`http://localhost:${server.address().port}/`)
  await page.bringToFront()
  const app = await api(`/app-manifests/${await code}/conversions`, { method: 'POST' })
  server.close()
  mkdirSync(CONFIG, { recursive: true })
  writeFileSync(PEM_FILE, app.pem, { mode: 0o600 })
  chmodSync(PEM_FILE, 0o600)
  writeFileSync(APP_FILE, JSON.stringify({ id: app.id, clientId: app.client_id, slug: app.slug }, null, 2) + '\n', { mode: 0o600 })
  console.log(`✓ made the App ${app.slug}`)
}

// The repos the App can reach, or null when it is not installed on the account.
async function reach(app, pem) {
  const jwt = appJwt({ clientId: app.clientId, pem })
  const install = (await api('/app/installations', { jwt })).find(i => i.account.login === OWNER)
  if (!install) return null
  if (install.repository_selection === 'all') return 'all'
  const { token } = await api(`/app/installations/${install.id}/access_tokens`, { jwt, method: 'POST' })
  const { repositories } = await api('/installation/repositories?per_page=100', { token })
  return new Set(repositories.map(r => r.full_name))
}

const gh = (args, input) =>
  spawnSync('gh', args, { input, encoding: 'utf8', env: { ...process.env, GH_TOKEN: ghToken() } })
let cachedToken
const ghToken = () =>
  (cachedToken ??= spawnSync('gh', ['auth', 'token', '--user', OWNER], { encoding: 'utf8' }).stdout.trim())

function saved(repo) {
  const vars = gh(['variable', 'list', '--repo', repo, '--json', 'name', '-q', '.[].name']).stdout
  const secrets = gh(['secret', 'list', '--repo', repo, '--json', 'name', '-q', '.[].name']).stdout
  return vars.includes('RELEASE_APP_CLIENT_ID') && secrets.includes('RELEASE_APP_PRIVATE_KEY')
}

async function main(argv) {
  const check = argv.includes('--check')
  const family = JSON.parse(readFileSync(join(KIT, '../footer/family.json'), 'utf8'))
  const repos = targetRepos({ family })
  let context
  if (!existsSync(APP_FILE)) {
    if (check) return report(repos, null)
    context = await browser()
    await createApp(context.pages()[0] ?? (await context.newPage()))
  }
  const app = JSON.parse(readFileSync(APP_FILE, 'utf8'))
  const pem = readFileSync(PEM_FILE, 'utf8')
  let repoReach = await reach(app, pem)
  if (!repoReach && !check) {
    context ??= await browser()
    const page = context.pages()[0] ?? (await context.newPage())
    console.log('In the Chrome window: choose "All repositories" (or the Workbench repos), then click "Install".')
    await page.goto(`https://github.com/apps/${app.slug}/installations/new`)
    await page.bringToFront()
    while (!(repoReach = await reach(app, pem))) await new Promise(r => setTimeout(r, 5000))
    console.log('✓ the App is installed')
  }
  await context?.close()
  if (!check) {
    for (const repo of repos) {
      if (repoReach !== 'all' && !repoReach.has(repo)) continue
      const [variable, secret] = saveCommands(repo, app.clientId)
      const ok = gh(variable).status === 0 && gh(secret, pem).status === 0
      console.log(`${ok ? '✓' : '✗'} ${repo}: ${ok ? 'App saved' : 'gh could not save the App'}`)
    }
  }
  return report(repos, app, repoReach)
}

function report(repos, app, repoReach) {
  let missing = 0
  for (const repo of repos) {
    const installed = repoReach === 'all' || repoReach?.has?.(repo)
    const ok = app && installed && saved(repo)
    if (!ok) missing++
    console.log(`${ok ? '✓' : '✗'} ${repo}: ${!app ? 'no App yet' : !installed ? 'the App is not installed here' : ok ? 'ready' : 'App not saved'}`)
  }
  process.exitCode = missing ? 1 : 0
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(err => {
    console.error(`✗ ${err.message}`)
    process.exit(1)
  })
}
