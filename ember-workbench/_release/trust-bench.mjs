#!/usr/bin/env node
// Configures trusted publishing for each package of the Ember Workbench, then releases. Run it on
// your laptop, in your own terminal tab: npm asks for 2FA, and a browser window opens for PyPI
// and RubyGems.org.
//
//   trust-bench.mjs [--check] [--yes] [--only <step>[,<step>]] [--tools <tool>[,<tool>]]
//                   [--no-release] [--browser chrome|chromium]
//
//   --check        audit the repos and show the work of each step, and change nothing
//   --yes          start with no question
//   --only         do only these steps (the names in the list below)
//   --tools        only these repos (the tool names in repos.txt, for example lattice or veneer)
//   --no-release   do not run release-workbench.sh
//   --browser      chrome (Google Chrome, the default) or chromium (the browser of Playwright)
//
// The script first runs the audit of the release kit on each repo in repos.txt, from GitHub and
// the registries. The plan comes from the audit and from release-kit.json of each repo. Each step
// skips the work that is done, so after a failure, fix the cause and run the script again.
//
// The steps, in order:
//   npm-orgs    the npm org of each new scope (the browser opens the form, and you create it)
//   npm-claim   claim each npm name that is not on npm: claim.mjs of the release kit publishes a
//               0.0.0 stub, sets trust, deprecates the stub and sets 2FA for publish
//   npm-trust   release.yml of the repo as the trusted publisher of each npm package whose
//               latest version did not come through OIDC (`npm trust github`)
//   pypi        the trusted publisher of each PyPI project in release-kit.json with no attested
//               release (a pending publisher for a new name)
//   rubygems    the same for each gem in release-kit.json
//   release     release-workbench.sh: release each repo with something new, then update the site
//   audit       the audit again, with the secrets that can publish with a token
//
// A new npm trust expires after 2 days if no publish uses it. A pending publisher expires after
// 12 hours on RubyGems.org and after 30 days on PyPI. So the release step comes right after the
// trust steps. A project or a gem that release-kit.json does not list is not released, so the
// script skips it and tells you. A new gem also needs "rubygemsOwner" in release-kit.json.
//
// The browser has its own profile (~/.config/ember-workbench/browser), so a login stays for the
// next run. You log in and do 2FA in the window. When a site asks for the password again, the
// script asks for it in the terminal and types it in the page. It never stores a password.
//
// It needs gh with a login for joegaudet, npm 11.15.0 or later with a login from `npm login`,
// Playwright (`npm ci` in _tests/) and, for the release step, what release-workbench.sh needs:
// the claude CLI and the oss-release skill. npm refuses a token that bypasses 2FA for the trust
// commands.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { auditRepo, githubSource, repoSecrets, report } from '../release-kit/audit.mjs'
import { claimSteps, stubManifest, waitForStub } from '../release-kit/claim.mjs'
import { CONFIG, NPM_TRUST_MIN, compareVersions, normalize } from '../release-kit/registry.mjs'
import { WINDOW, trustArgs } from '../release-kit/trust.mjs'
import { lazyBrowser, loadPlaywright, pypiAddPending, pypiAddTrusted, rubygemsAddPending, rubygemsAddTrusted } from './ship-bench-forms.mjs'
import { GEM_ENV, PYPI_ENV, trustState } from './trust-publishers.mjs'
import { findTool, parseRepos } from './workbench.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const GH_USER = 'joegaudet'
const WORKFLOW = 'release.yml'
export const STEPS = ['npm-orgs', 'npm-claim', 'npm-trust', 'pypi', 'rubygems', 'release', 'audit']

// ---- pure helpers (tested in trust-bench.test.mjs) ----

export function parseArgs(argv) {
  const opts = { check: false, yes: false, only: null, tools: null, release: true, browser: 'chrome', help: false }
  const list = (text) => text.split(',').map((s) => s.trim()).filter(Boolean)
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      const v = argv[++i]
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value`)
      return v
    }
    if (a === '--check') opts.check = true
    else if (a === '--yes') opts.yes = true
    else if (a === '--help') opts.help = true
    else if (a === '--no-release') opts.release = false
    else if (a === '--only') opts.only = list(value())
    else if (a === '--tools') opts.tools = list(value())
    else if (a === '--browser') opts.browser = value()
    else throw new Error(`unknown argument ${a}. See --help.`)
  }
  for (const name of opts.only ?? []) if (!STEPS.includes(name)) throw new Error(`no step "${name}". The steps are: ${STEPS.join(', ')}`)
  if (!['chrome', 'chromium'].includes(opts.browser)) throw new Error('--browser must be chrome or chromium')
  return opts
}

/** The repos of the names (tool or repo names), in the order of the names; each repo with none. */
export function selectRepos(listed, names) {
  if (!names) return listed.map((t) => t.repo)
  return names.map((name) => findTool(listed, name).repo)
}

/**
 * The work for one repo, from its audit (auditRepo of the release kit) and its release-kit.json
 * (normalized, or null when the repo has none).
 */
export function planRepo(result, config) {
  const listed = (entries, p) => (entries ?? []).some((e) => e.dir === p.dir || e.name === p.name)
  const plan = { repo: result.repo, claim: [], trust: [], pypi: [], gems: [], unlisted: [], noOwner: [] }
  for (const p of result.npm) {
    if (!p.exists) plan.claim.push(p.name)
    // A stub is in the list too: its trust expires after 2 days with no publish.
    else if (!p.oidc) plan.trust.push(p.name)
  }
  for (const [label, list, entries, out] of [
    ['PyPI', result.pypi, config?.pypi, plan.pypi],
    ['RubyGems', result.rubygems, config?.rubygems, plan.gems],
  ]) {
    for (const p of list) {
      if (p.attested) continue
      if (!listed(entries, p)) plan.unlisted.push(`${label} ${p.name}`)
      // RubyGems.org creates a new gem through OIDC only when release.yml names its owner.
      else if (label === 'RubyGems' && !p.exists && !config.rubygemsOwner) plan.noOwner.push(p.name)
      else out.push({ name: p.name, pending: !p.exists })
    }
  }
  return plan
}

/** The npm scopes of the names, each one time. */
export function scopesOf(names) {
  return [...new Set(names.filter((n) => n.startsWith('@')).map((n) => n.slice(1).split('/')[0]))]
}

/** The README of the 0.0.0 stub. It is the same as the one that claim.mjs writes. */
export function stubReadme(name, config) {
  return `# ${name}\n\nThis version is a placeholder. It reserves the name for [${config.repo}](https://github.com/${config.repo}).\nInstall a later version.\n`
}

// ---- output and commands ----

const say = (text) => console.log(`\n\x1b[1;36m=== ${text}\x1b[0m`)
const ok = (text) => console.log(`  \x1b[32m✓\x1b[0m ${text}`)
const todo = (text) => console.log(`  \x1b[33m•\x1b[0m ${text}`)
const bad = (text) => console.log(`  \x1b[31m✗\x1b[0m ${text}`)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function call(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts })
  if (r.error) throw new Error(`${cmd} could not start: ${r.error.message}`)
  return { status: r.status, stdout: (r.stdout ?? '').trim(), stderr: (r.stderr ?? '').trim() }
}

/** A command with your terminal: you see its output, and it can ask for 2FA. */
function live(cmd, args, opts = {}) {
  console.log(`\x1b[2m+ ${[cmd, ...args].join(' ')}\x1b[0m`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts })
  if (r.error) throw new Error(`${cmd} could not start: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (exit code ${r.status})`)
}

async function ask(question) {
  if (!process.stdin.isTTY) return false
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try { return /^y(es)?$/i.test((await rl.question(question)).trim()) } finally { rl.close() }
}

/** Asks for the password of a site that checks it again, with no echo. It is not stored. */
async function askPassword(site) {
  process.stdout.write(`\n${site} asks for your password again. Type it here (it does not show, and the script does not store it): `)
  spawnSync('stty', ['-echo'], { stdio: 'inherit' })
  const rl = createInterface({ input: process.stdin })
  try {
    return await new Promise((resolve) => rl.once('line', resolve))
  } finally {
    rl.close()
    spawnSync('stty', ['echo'], { stdio: 'inherit' })
    process.stdout.write('\n')
  }
}

async function npmOrgExists(org) {
  const res = await fetch(`https://registry.npmjs.org/-/org/${org}/package`)
  if (res.status === 404) return false
  if (!res.ok) throw new Error(`the npm registry answered ${res.status} for the org ${org}`)
  return true
}

async function onNpm(name) {
  const res = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2f')}`)
  if (res.status === 404) return false
  if (!res.ok) throw new Error(`the npm registry answered ${res.status} for ${name}`)
  return true
}

/** Runs fn on each item, at most `limit` at a time, and keeps the order. */
async function pool(items, limit, fn) {
  const out = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/** The audit of each repo, from GitHub, and its release-kit.json. */
async function auditAll(repos, { secrets = false } = {}) {
  const token = process.env.GH_TOKEN || null
  return pool(repos, 4, async (repo) => {
    const source = githubSource(repo, { fetch, token })
    const text = await source.read(CONFIG)
    const config = text ? normalize(JSON.parse(text)) : null
    const result = await auditRepo(repo, { source, fetch, secrets: secrets ? await repoSecrets(repo, { fetch, token }) : null })
    return { result, config }
  })
}

// ---- the steps ----

/**
 * The steps. `items()` gives the work that is left (a list of { repo, name, label }), and
 * `run(ctx, items)` does it and gives the failures.
 */
function steps(plans, repos) {
  const flat = (key) => plans.flatMap((p) => p[key].map((x) => (typeof x === 'string' ? { repo: p.repo, name: x } : { repo: p.repo, ...x })))
  const claims = flat('claim')
  return [
    {
      name: 'npm-orgs',
      title: 'the npm org of each new scope',
      async items() {
        const orgs = scopesOf(claims.map((c) => c.name))
        const left = (await Promise.all(orgs.map(async (org) => ((await npmOrgExists(org)) ? null : org)))).filter(Boolean)
        return left.map((org) => ({ name: org, label: `@${org} (${claims.filter((c) => c.name.startsWith(`@${org}/`)).map((c) => c.repo)[0]})` }))
      },
      async run(ctx, items) {
        const page = await ctx.browser.page()
        for (const { name: org } of items) {
          await page.goto('https://www.npmjs.com/org/create')
          console.log(`  In the browser window, create the npm org "${org}" (the free plan: public packages). The script waits.`)
          const end = Date.now() + 20 * 60_000
          while (!(await npmOrgExists(org))) {
            if (Date.now() > end) return [`the npm org ${org} is not there after 20 minutes`]
            await sleep(5000)
          }
          ok(`npm org ${org}`)
        }
        return []
      },
    },
    {
      name: 'npm-claim',
      title: 'claim each npm name that is not on npm (a 0.0.0 stub, trust, deprecate, 2FA)',
      npm: true,
      async items() {
        const left = (await Promise.all(claims.map(async (c) => ((await onNpm(c.name)) ? null : c)))).filter(Boolean)
        return left.map((c) => ({ ...c, label: `${c.name} (${c.repo})` }))
      },
      async run(ctx, items) {
        const failed = []
        for (const { repo, name } of items) {
          const config = { repo }
          const dir = mkdtempSync(join(tmpdir(), 'trust-bench-claim-'))
          try {
            writeFileSync(join(dir, 'package.json'), `${JSON.stringify(stubManifest(name, config), null, 2)}\n`)
            writeFileSync(join(dir, 'README.md'), stubReadme(name, config))
            for (const step of claimSteps(name, config, dir)) {
              live('npm', step)
              if (step[0] === 'publish') {
                console.log(`  Waiting until npm shows ${name}@0.0.0 (npm processes a new package first)...`)
                if (!(await waitForStub(name, fetch))) throw new Error(`${name}@0.0.0 is not on npm after 15 minutes`)
              }
            }
            ok(`${name}: claimed for ${repo}`)
            ctx.trusted.push(name)
          } catch (e) {
            bad(`${name}: ${e.message}`)
            failed.push(`npm ${name}: ${e.message}. Run the script again: the next run sets the trust of a stub.`)
          } finally {
            rmSync(dir, { recursive: true, force: true })
          }
        }
        return failed
      },
    },
    {
      name: 'npm-trust',
      title: 'release.yml as the trusted publisher of each npm package not published through OIDC',
      npm: true,
      async items() {
        return flat('trust').map((t) => ({ ...t, label: `${t.name} (${t.repo})` }))
      },
      async run(ctx, items) {
        const failed = []
        if (items.length > WINDOW) console.log(`  npm lets about ${WINDOW} packages through one 5-minute 2FA window. npm can ask for 2FA again.`)
        for (const { repo, name } of items) {
          const list = call('npm', ['trust', 'list', name, '--json'], { stdio: ['inherit', 'pipe', 'pipe'] })
          if (list.status !== 0) {
            if (/E403/.test(list.stderr)) {
              throw new Error(`npm refused \`npm trust list ${name}\` (403). npm does not accept a token that bypasses 2FA for ` +
                'trust commands. Remove that token from this shell and ~/.npmrc, run `npm login`, then run this script again.')
            }
            failed.push(`npm ${name}: \`npm trust list\` failed: ${list.stderr.split('\n').pop()}`)
            continue
          }
          const state = trustState(list.stdout, repo)
          if (state === 'ours') { ok(`${name}: trust is set`); continue }
          if (state === 'other') {
            bad(`${name}: a different trusted publisher`)
            failed.push(`npm ${name} has a different trusted publisher, and npm allows only one. See it with ` +
              `\`npm trust list ${name}\`. Remove a wrong one with \`npm trust revoke ${name} --id <id>\`.`)
            continue
          }
          try {
            live('npm', trustArgs(name, { repo }))
            ok(`${name}: ${repo} / ${WORKFLOW}`)
            ctx.trusted.push(name)
          } catch (e) {
            failed.push(`npm ${name}: ${e.message}`)
          }
          // npm asks for a pause between calls, so the registry does not limit the rate.
          await sleep(2000)
        }
        return failed
      },
    },
    {
      name: 'pypi',
      title: 'the PyPI trusted publisher of each project in release-kit.json',
      browser: true,
      async items() {
        return flat('pypi').map((p) => ({ ...p, label: `${p.name} (${p.repo}${p.pending ? ', a pending publisher' : ''})` }))
      },
      async run(ctx, items) {
        const page = await ctx.browser.page()
        const failed = []
        for (const { repo, name, pending } of items) {
          const [owner, repoName] = repo.split('/')
          const args = { project: name, owner, repo: repoName, workflow: WORKFLOW, environment: PYPI_ENV, askPassword }
          try {
            await (pending ? pypiAddPending(page, args) : pypiAddTrusted(page, args))
          } catch (e) {
            failed.push(`PyPI ${name}: ${e.message}`)
          }
        }
        return failed
      },
    },
    {
      name: 'rubygems',
      title: 'the RubyGems.org trusted publisher of each gem in release-kit.json',
      browser: true,
      async items() {
        return flat('gems').map((g) => ({ ...g, label: `${g.name} (${g.repo}${g.pending ? ', a pending publisher' : ''})` }))
      },
      async run(ctx, items) {
        const page = await ctx.browser.page()
        const failed = []
        for (const { repo, name, pending } of items) {
          const [owner, repoName] = repo.split('/')
          const args = { gem: name, owner, repo: repoName, workflow: WORKFLOW, environment: GEM_ENV, askPassword }
          try {
            if ((await (pending ? rubygemsAddPending(page, args) : rubygemsAddTrusted(page, args))) === 'added' && pending) ctx.pendingGems.push(name)
          } catch (e) {
            failed.push(`RubyGems.org ${name}: ${e.message}`)
          }
        }
        return failed
      },
    },
    {
      name: 'release',
      title: 'release-workbench.sh: release each repo with something new, then update the site',
      async items() {
        return [{ label: 'release-workbench.sh decides which repos to release' }]
      },
      async run() {
        live('bash', [join(HERE, 'release-workbench.sh')])
        return []
      },
    },
    {
      name: 'audit',
      title: 'the audit again, with the secrets',
      async items() {
        return [{ label: `${repos.length} repos` }]
      },
      async run() {
        const audits = await auditAll(repos, { secrets: true })
        console.log(report(audits.map((a) => a.result)))
        return []
      },
    },
  ]
}

// ---- checks before the work ----

function needs(chosen) {
  const problems = []
  if (chosen.some((s) => s.npm)) {
    const npm = call('npm', ['--version'])
    if (npm.status !== 0 || compareVersions(npm.stdout, NPM_TRUST_MIN) < 0) problems.push(`npm must be ${NPM_TRUST_MIN} or later (npm install -g npm@latest)`)
    else if (call('npm', ['whoami']).status !== 0) problems.push('npm has no login (npm login)')
  }
  if (chosen.some((s) => s.browser || s.name === 'npm-orgs')) {
    try { loadPlaywright() } catch (e) { problems.push(e.message) }
  }
  if (chosen.some((s) => s.name === 'release')) {
    const releaseAll = process.env.RELEASE_ALL || join(homedir(), '.claude/skills/oss-release/release-all.sh')
    if (!existsSync(releaseAll)) problems.push(`no release-all.sh at ${releaseAll} (install the oss-release skill)`)
    if (call('sh', ['-c', 'command -v claude']).status !== 0) problems.push('the claude CLI is not on PATH (release-workbench.sh needs it)')
  }
  return problems
}

function preflight() {
  if (process.env.GH_TOKEN) return
  const token = call('gh', ['auth', 'token', '--user', GH_USER])
  if (token.status === 0 && token.stdout) process.env.GH_TOKEN = token.stdout
  else throw new Error(`gh has no login for ${GH_USER} (gh auth login)`)
}

async function main(argv) {
  const opts = parseArgs(argv)
  if (opts.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].replace(/^#!.*\n/, '').replace(/^\/\/ ?/gm, ''))
    return 0
  }
  preflight()
  const repos = selectRepos(parseRepos(readFileSync(join(HERE, 'repos.txt'), 'utf8')), opts.tools)

  say(`The audit of ${repos.length} repos (GitHub, npm, PyPI, RubyGems.org)`)
  const plans = (await auditAll(repos)).map(({ result, config }) => planRepo(result, config))
  const all = steps(plans, repos)
  const chosen = all.filter((s) => (opts.only ? opts.only.includes(s.name) : true) && (opts.release || s.name !== 'release'))

  say('The work of each step')
  const work = []
  for (const s of chosen) {
    const items = await s.items()
    work.push({ step: s, items })
    if (!items.length) { ok(`${s.name.padEnd(10)} ${s.title}: nothing to do`); continue }
    todo(`${s.name.padEnd(10)} ${s.title}`)
    for (const item of items) console.log(`      ${item.label}`)
  }
  const notes = [
    ...plans.flatMap((p) => p.unlisted.map((u) => `${p.repo}: ${u} is not in release-kit.json, so the release does not publish it. Skipped.`)),
    ...plans.flatMap((p) => p.noOwner.map((g) => `${p.repo}: the new gem ${g} needs "rubygemsOwner" in release-kit.json. Skipped.`)),
  ]
  if (notes.length) {
    say('Skipped')
    for (const n of notes) todo(n)
  }
  const left = work.filter((w) => w.items.length)
  if (opts.check) {
    console.log(`\n--check: nothing changed. ${left.length} steps have work. Run the script without --check to do it.`)
    return 0
  }
  if (!left.length) { console.log('\nNothing to do.'); return 0 }

  const problems = needs(left.map((w) => w.step))
  if (problems.length) throw new Error(`fix these first:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  if (!opts.yes && !(await ask(`\nDo the ${left.length} steps in order? They publish npm stubs, set trust and release. [y/N] `))) {
    console.log('Nothing done.')
    return 1
  }

  const ctx = { browser: lazyBrowser({ channel: opts.browser }), trusted: [], pendingGems: [] }
  const failed = []
  try {
    for (const { step, items } of left) {
      // A failure before the release stops the run: a release with a missing publisher fails.
      if (step.name === 'release' && failed.length) break
      say(`${step.name}: ${step.title}`)
      failed.push(...(await step.run(ctx, items)))
    }
  } finally {
    await ctx.browser.close()
  }

  if (ctx.trusted.length) todo(`A new npm trust expires after 2 days if no publish uses it (${ctx.trusted.length} packages this run).`)
  if (ctx.pendingGems.length) todo(`A pending RubyGems.org publisher expires after 12 hours: ${ctx.pendingGems.join(', ')}.`)
  if (failed.length) {
    say('Not done')
    for (const f of failed) bad(f)
    console.log('\nFix these, then run the script again. It skips the work that is done.')
    return 1
  }
  console.log('\n\x1b[1;32mDone.\x1b[0m')
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try { process.exitCode = await main(process.argv.slice(2)) } catch (e) {
    console.error(`\x1b[1;31m✗ ${e.message}\x1b[0m`)
    process.exitCode = 1
  }
}
