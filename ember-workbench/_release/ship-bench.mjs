#!/usr/bin/env node
// Ships the two new tools of the bench, Foreman and Till, in one command. It releases the Dovetail
// gems first, because the Foreman gems need them. Run it on your laptop, in your own terminal tab:
// npm asks for 2FA, and a browser window opens for RubyGems.org, PyPI and npm.
//
//   ship-bench.mjs [--check] [--yes] [--only <step>[,<step>]] [--native-version <version>]
//                  [--browser chrome|chromium]
//
//   --check            show the state of each step, and change nothing
//   --yes              start with no question
//   --only             do only these steps (the names in the list below)
//   --native-version   the version of the Foreman gems and of foreman-fastapi (default 0.1.0: the
//                      changeset of the first release gives the npm packages 0.1.0)
//   --browser          chrome (Google Chrome, the default) or chromium (the browser of Playwright)
//
// Each step looks first at GitHub, npm, RubyGems.org and PyPI, and skips the work that is done.
// After a failure, fix the cause and run the script again: it continues where it stopped.
//
// The steps, in order:
//   site-kit             merge joegaudet.github.io#46 (the kit names the RubyGems.org owner)
//   dovetail-kit         merge joegaudet/dovetail#8 (that kit in Dovetail)
//   dovetail-publishers  pending trusted publishers on RubyGems.org: dovetail, dovetail-rails
//   dovetail-gems        a Dovetail patch release: its gem job makes the two gems
//   foreman-kit          merge joegaudet/foreman#2 (the owner, and the fix of ship-foreman.sh)
//   foreman-vendor       foreman#3: `bundle lock` with the Dovetail gems, then merge it
//   foreman-versions     the version of the Foreman gems and of foreman-fastapi (a PR, merged)
//   npm-orgs             the npm orgs foreman-ts and till-ts (the browser opens the form)
//   foreman-npm          scripts/setup-foreman.sh: claim each npm name, and set trust
//   foreman-pages        GitHub Pages from GitHub Actions for joegaudet/foreman
//   foreman-publishers   pending trusted publishers: foreman-harness and foreman-rails
//                        (RubyGems.org), foreman-fastapi (PyPI)
//   foreman-ship         scripts/ship-foreman.sh: the release, the Jig PR and the site
//   till-npm             scripts/release-kit/claim.mjs for each npm name of Till
//   till-pages           GitHub Pages from GitHub Actions for joegaudet/till
//   till-release         release.sh of the oss-release skill releases Till
//   site-update          release-workbench.sh --no-release, when the docs of both tools answer
//   till-footer          "slug": "till" in workbench-footer.json of Till, and the family.json
//                        of the site (a PR, merged)
//   site-repos           joegaudet/foreman in repos.txt (a site PR, merged)
//
// A pending publisher on RubyGems.org expires after 12 hours, and a new npm trust expires after
// 2 days with no publish. So each publisher step comes right before its release step.
//
// The browser has its own profile (~/.config/ember-workbench/browser), so a login stays for the
// next run. You log in and do 2FA in the window. The script never reads or stores a password.
//
// It needs gh with a login for joegaudet, npm 11.15.0 or later with a login, git, Ruby with
// Bundler, the oss-release skill (~/.claude/skills/oss-release) and Playwright (`npm ci` in
// _tests/). The checkouts come from repos.txt, or from DOVETAIL_DIR, FOREMAN_DIR and TILL_DIR.
import { execFile, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { lazyBrowser, pypiAddPending, rubygemsAddPending } from './ship-bench-forms.mjs'
import { atLeast, GEM_ENV, PYPI_ENV } from './trust-publishers.mjs'
import { changeset, parseRepos } from './workbench.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const GH_USER = 'joegaudet'
const WORKFLOW = 'release.yml'
const OSS = join(homedir(), '.claude/skills/oss-release')
const SITE_REPO = 'joegaudet/joegaudet.github.io'
const DOVETAIL = 'joegaudet/dovetail'
const FOREMAN = 'joegaudet/foreman'
const TILL = 'joegaudet/till'
const FOREMAN_BRANCH = 'feat/joe/foreman-v1'
const FOREMAN_GEMS = ['foreman-harness', 'foreman-rails']
const DOVETAIL_GEMS = ['dovetail', 'dovetail-rails']
const GEM_VERSION_FILE = 'ruby/foreman-harness/lib/foreman/harness/version.rb'
const PYPROJECT = 'python/foreman-fastapi/pyproject.toml'
export const DEFAULT_NATIVE_VERSION = '0.1.0'

// ---- pure helpers (tested in ship-bench.test.mjs) ----

export function parseArgs(argv) {
  const opts = { check: false, yes: false, only: null, nativeVersion: DEFAULT_NATIVE_VERSION, browser: 'chrome', help: false }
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
    else if (a === '--only') opts.only = value().split(',').map((s) => s.trim()).filter(Boolean)
    else if (a === '--native-version') opts.nativeVersion = value()
    else if (a === '--browser') opts.browser = value()
    else throw new Error(`unknown argument ${a}. See --help.`)
  }
  if (!/^\d+\.\d+\.\d+$/.test(opts.nativeVersion)) throw new Error(`--native-version must be like 0.1.0, not ${opts.nativeVersion}`)
  if (!['chrome', 'chromium'].includes(opts.browser)) throw new Error('--browser must be chrome or chromium')
  return opts
}

/**
 * The state of the checks of a commit: pass, fail, pending or none. The arguments are the
 * check_runs of `GET commits/{sha}/check-runs` and the statuses of `GET commits/{sha}/status`.
 */
export function checksState(checkRuns, statuses = []) {
  const results = [
    ...checkRuns.map((c) => (c.status === 'completed' ? c.conclusion : 'pending')),
    ...statuses.map((s) => s.state),
  ]
  if (!results.length) return 'none'
  if (results.some((r) => ['failure', 'error', 'cancelled', 'timed_out', 'action_required', 'startup_failure', 'stale'].includes(r))) return 'fail'
  if (results.every((r) => ['success', 'neutral', 'skipped'].includes(r))) return 'pass'
  return 'pending'
}

/** The newest v* tag, from the refs of `gh api repos/R/git/matching-refs/tags/v`. */
export function latestVersionTag(refs) {
  const tags = refs
    .map((r) => r.ref.replace(/^refs\/tags\//, ''))
    .filter((t) => /^v\d+\.\d+\.\d+$/.test(t))
    .map((t) => ({ t, n: t.slice(1).split('.').map(Number) }))
  tags.sort((a, b) => a.n[0] - b.n[0] || a.n[1] - b.n[1] || a.n[2] - b.n[2])
  return tags.at(-1)?.t ?? null
}

/** True when release.yml names the RubyGems.org owner, so its gem job can create a new gem. */
export function hasOwnerInput(yml) {
  return /^\s*owner:\s*['"]?\d+['"]?\s*$/m.test(yml ?? '')
}

/** A version that a release made: not missing, and not the 0.0.0 stub of claim.mjs. */
export function released(version) {
  return Boolean(version) && version !== '0.0.0'
}

export function gemVersion(text) {
  return text.match(/VERSION\s*=\s*["']([^"']+)["']/)?.[1] ?? null
}

export function setGemVersion(text, version) {
  if (!gemVersion(text)) throw new Error('no VERSION in the file')
  return text.replace(/(VERSION\s*=\s*["'])[^"']+(["'])/, `$1${version}$2`)
}

/** The version in the [project] table of a pyproject.toml. */
export function pyprojectVersion(text) {
  const project = text.split(/^\[/m).find((table) => table.startsWith('project]'))
  return project?.match(/^version\s*=\s*["']([^"']+)["']/m)?.[1] ?? null
}

export function setPyprojectVersion(text, version) {
  const tables = text.split(/^(?=\[)/m)
  const i = tables.findIndex((table) => table.startsWith('[project]'))
  if (i < 0 || !pyprojectVersion(text)) throw new Error('no version in the [project] table')
  tables[i] = tables[i].replace(/^(version\s*=\s*["'])[^"']+(["'])/m, `$1${version}$2`)
  return tables.join('')
}

/** repos.txt with the line of the repo in force, and the note that kept it out removed. */
export function enableRepo(text, repo) {
  if (text.split('\n').some((line) => line.trim().startsWith(`${repo}:`))) return text
  const lines = text.split('\n')
  const i = lines.findIndex((line) => new RegExp(`^#\\s*${repo.replace('/', '\\/')}:`).test(line))
  if (i < 0) throw new Error(`repos.txt has no line for ${repo}`)
  lines[i] = lines[i].replace(/^#\s*/, '')
  const name = repo.split('/')[1]
  const note = lines.findIndex((line, j) => j < i && line.startsWith('#') && line.toLowerCase().includes(`${name} ships first`))
  if (note >= 0) lines.splice(note, 1)
  return lines.join('\n')
}

/** workbench-footer.json of a tool that is now in the Workbench: its slug, and no logo of its own. */
export function setFooterSlug(text, slug) {
  return text
    .replace(/("slug"\s*:\s*)(null|"[^"]*")/, `$1"${slug}"`)
    .replace(/^\s*"logo"\s*:\s*"[^"]*",?\n/m, '')
}

/**
 * The change of the Till footer PR. The footer of Till looks up its slug in its own copy of the
 * footer kit (family.json), so sync that copy from the site (kit), then build the pages again.
 */
export function tillFooter(dir, kit, run = live) {
  const file = join(dir, 'workbench-footer.json')
  writeFileSync(file, setFooterSlug(readFileSync(file, 'utf8'), 'till'))
  run('node', ['scripts/workbench-footer/footer.mjs', '--from', kit], { cwd: dir })
  run('node', ['scripts/build-site.mjs'], { cwd: dir })
}

/** The status of a tool in _tests/tools.mjs of the site ('shipped' or 'bench'), or null. */
export function toolStatus(text, id) {
  return text.match(new RegExp(`\\{\\s*id:\\s*'${id}'[^}]*?status:\\s*'(\\w+)'`))?.[1] ?? null
}

// ---- output ----

const say = (text) => console.log(`\n\x1b[1;36m=== ${text}\x1b[0m`)
const ok = (text) => console.log(`  \x1b[32m✓\x1b[0m ${text}`)
const todo = (text) => console.log(`  \x1b[33m•\x1b[0m ${text}`)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ---- commands ----

function call(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts })
  if (r.error) throw new Error(`${cmd} could not start: ${r.error.message}`)
  return { status: r.status, stdout: (r.stdout ?? '').trim(), stderr: (r.stderr ?? '').trim() }
}

function run(cmd, args, opts = {}) {
  const r = call(cmd, args, opts)
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed${r.stderr ? `:\n${r.stderr}` : ''}`)
  return r.stdout
}

/** A command with your terminal: you see its output, and it can ask for 2FA. */
function live(cmd, args, opts = {}) {
  console.log(`\x1b[2m+ ${[cmd, ...args].join(' ')}\x1b[0m`)
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opts })
  if (r.error) throw new Error(`${cmd} could not start: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed (exit code ${r.status})`)
}

const execFileAsync = promisify(execFile)

async function gh(args) {
  try {
    const { stdout } = await execFileAsync('gh', args, { maxBuffer: 64 * 1024 * 1024 })
    return stdout.trim()
  } catch (e) {
    if (/HTTP 404|Not Found/.test(`${e.stderr}`)) return null
    throw new Error(`gh ${args.join(' ')} failed:\n${`${e.stderr}`.trim()}`)
  }
}

async function ghJson(args) {
  const out = await gh(args)
  return out === null ? null : JSON.parse(out)
}

/** A file of a repo at a ref, or null. */
function ghFile(repo, ref, path) {
  return gh(['api', '-H', 'Accept: application/vnd.github.raw', `repos/${repo}/contents/${path}?ref=${encodeURIComponent(ref)}`])
}

async function status(url) {
  const res = await fetch(url, { method: 'GET', redirect: 'follow' })
  return res.status
}

async function npmLatest(name) {
  const res = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2f')}`)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`the npm registry answered ${res.status} for ${name}`)
  return (await res.json())['dist-tags']?.latest ?? null
}

const gemExists = async (name) => (await status(`https://rubygems.org/api/v1/gems/${name}.json`)) === 200
const pypiExists = async (name) => (await status(`https://pypi.org/pypi/${name}/json`)) === 200
const missing = async (names, exists) => (await Promise.all(names.map(async (n) => ((await exists(n)) ? null : n)))).filter(Boolean)

async function waitFor(what, test, { minutes = 15, every = 15 } = {}) {
  const end = Date.now() + minutes * 60_000
  let told = false
  while (Date.now() < end) {
    if (await test()) return
    if (!told) { console.log(`  Waiting for ${what} (up to ${minutes} minutes)...`); told = true }
    await sleep(every * 1000)
  }
  throw new Error(`${what}: not there after ${minutes} minutes`)
}

/** The public npm packages of a repo at a ref. */
async function npmPackages(repo, ref) {
  const tree = await ghJson(['api', `repos/${repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`])
  if (!tree) throw new Error(`no ${ref} in ${repo}`)
  const files = tree.tree.filter((e) => e.type === 'blob' && /^packages\/[^/]+\/package\.json$/.test(e.path)).map((e) => e.path)
  const manifests = await Promise.all(files.map(async (path) => JSON.parse(await ghFile(repo, ref, path))))
  return manifests.filter((m) => !m.private && m.name).map((m) => m.name).sort()
}

async function notOnNpm(repo, ref) {
  const names = await npmPackages(repo, ref)
  return { names, missing: await missing(names, async (n) => (await npmLatest(n)) !== null) }
}

/** Asks the public registry, so it needs no npm login. */
export async function npmOrgExists(org, get = fetch) {
  const res = await get(`https://registry.npmjs.org/-/org/${org}/package`)
  if (res.status === 404) return false
  if (!res.ok) throw new Error(`the npm registry answered ${res.status} for the org ${org}`)
  return true
}

// ---- git ----

// The token goes to git through the environment, so it is not in the arguments of a process.
const AUTH = ['-c', 'credential.helper=', '-c', 'credential.helper=!f(){ echo username=x-access-token; echo "password=$GH_TOKEN"; }; f']

function checkouts() {
  const listed = parseRepos(readFileSync(join(HERE, 'repos.txt'), 'utf8'))
  const dir = (repo) => {
    const name = repo.split('/')[1]
    const env = process.env[`${name.toUpperCase()}_DIR`]
    return env || listed.find((t) => t.repo === repo)?.checkout || join(homedir(), 'dev', name)
  }
  return { [DOVETAIL]: dir(DOVETAIL), [FOREMAN]: dir(FOREMAN), [TILL]: dir(TILL), [SITE_REPO]: run('git', ['-C', HERE, 'rev-parse', '--show-toplevel']) }
}

/**
 * A worktree of a branch from GitHub (fetched over HTTPS, because a checkout can fetch with the
 * SSH key of another account). With `branch`, the worktree is on that new local branch.
 */
function worktree(repo, from, { branch } = {}) {
  const checkout = checkouts()[repo]
  if (!existsSync(join(checkout, '.git'))) throw new Error(`no checkout of ${repo} at ${checkout}. Set ${repo.split('/')[1].toUpperCase()}_DIR.`)
  const ref = `refs/ship-bench/${from}`
  run('git', ['-C', checkout, ...AUTH, 'fetch', '-q', '--force', `https://github.com/${repo}.git`, `+refs/heads/${from}:${ref}`])
  const dir = mkdtempSync(join(tmpdir(), `ship-bench-${repo.split('/')[1]}-`))
  run('git', ['-C', checkout, 'worktree', 'add', '-q', ...(branch ? ['-B', branch] : ['--detach']), dir, ref])
  return {
    dir,
    git: (...args) => run('git', ['-C', dir, ...args]),
    push: (to, { force = false } = {}) =>
      run('git', ['-C', dir, ...AUTH, 'push', '-q', ...(force ? ['--force'] : []), `https://github.com/${repo}.git`, `HEAD:refs/heads/${to}`]),
    remove() {
      call('git', ['-C', checkout, 'worktree', 'remove', '--force', dir])
      if (branch) call('git', ['-C', checkout, 'branch', '-D', branch])
    },
  }
}

function bundleLock(dir) {
  const env = { ...process.env }
  delete env.BUNDLE_GEMFILE
  live('bundle', ['lock'], { cwd: dir, env })
}

// ---- pull requests and runs ----

// The reads use the REST API of GitHub.
async function prView(repo, n) {
  const p = await ghJson(['api', `repos/${repo}/pulls/${n}`])
  if (!p) throw new Error(`no PR ${repo}#${n}`)
  const state = p.merged_at ? 'MERGED' : p.state === 'open' ? 'OPEN' : 'CLOSED'
  return { number: p.number, state, isDraft: p.draft, headRefName: p.head.ref, sha: p.head.sha, sameRepo: p.head.repo?.full_name === repo, url: p.html_url }
}

async function openPr(repo, head) {
  const list = await ghJson(['api', `repos/${repo}/pulls?state=open&head=${repo.split('/')[0]}:${encodeURIComponent(head)}`])
  return list?.[0] ? { number: list[0].number, url: list[0].html_url } : null
}

// The site has no CI. A repo with CI must start a check before its PR merges.
const NO_CI = new Set([SITE_REPO])

/** Waits until the checks of the head of the PR pass. `sha`: the commit that was just pushed. */
async function waitChecks(repo, n, sha) {
  const start = Date.now()
  let last = ''
  for (;;) {
    const pr = await prView(repo, n)
    let state = 'pending'
    // Just after a push, the PR can still show the commit before it, with its checks.
    if (!sha || pr.sha === sha) {
      const runs = await ghJson(['api', `repos/${repo}/commits/${pr.sha}/check-runs?per_page=100`])
      const combined = await ghJson(['api', `repos/${repo}/commits/${pr.sha}/status`])
      state = checksState(runs?.check_runs ?? [], combined?.statuses ?? [])
    }
    if (state === 'pass') return pr
    if (state === 'fail') throw new Error(`a check of ${pr.url} failed. Fix it, then run the script again.`)
    if (state === 'none' && NO_CI.has(repo) && Date.now() - start > 30_000) return pr
    if (state === 'none' && Date.now() - start > 15 * 60_000) throw new Error(`no check started on ${pr.url} in 15 minutes`)
    const line = `  CI of ${pr.url}: ${state}`
    if (line !== last) { console.log(line); last = line }
    await sleep(20_000)
  }
}

async function mergePr(repo, n, sha) {
  let pr = await prView(repo, n)
  if (pr.state === 'MERGED') return
  if (pr.state !== 'OPEN') throw new Error(`${pr.url} is ${pr.state.toLowerCase()}, not open`)
  // GitHub has no REST call for this one.
  if (pr.isDraft) live('gh', ['pr', 'ready', String(n), '--repo', repo])
  pr = await waitChecks(repo, n, sha)
  // The sha makes GitHub refuse the merge when the head moved after the checks.
  live('gh', ['api', '-X', 'PUT', `repos/${repo}/pulls/${n}/merge`, '-f', 'merge_method=squash', '-f', `sha=${pr.sha}`, '--silent'])
  if (pr.sameRepo) call('gh', ['api', '-X', 'DELETE', `repos/${repo}/git/refs/heads/${pr.headRefName}`])
}

async function createPr(repo, { base, head, title, body }) {
  const pr = await ghJson(['api', `repos/${repo}/pulls`, '-f', `title=${title}`, '-f', `head=${head}`, '-f', `base=${base}`,
    '-f', `body=${body}\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)`])
  return { number: pr.number, url: pr.html_url }
}

/** Opens a PR from a worktree branch, or finds the open one, then merges it after its checks. */
async function shipBranch(repo, base, branch, { title, body, change }) {
  let pr = await openPr(repo, branch)
  let sha
  if (!pr) {
    const wt = worktree(repo, base, { branch })
    try {
      const message = await change(wt.dir)
      wt.git('add', '-A')
      wt.git('commit', '-q', '-m', message)
      sha = wt.git('rev-parse', 'HEAD')
      // The branch belongs to this script. A branch from a run that stopped before its PR goes.
      wt.push(branch, { force: true })
    } finally { wt.remove() }
    pr = await createPr(repo, { base, head: branch, title, body })
  }
  console.log(`  ${pr.url}`)
  await mergePr(repo, pr.number, sha)
}

async function latestTag(repo) {
  return latestVersionTag((await ghJson(['api', `repos/${repo}/git/matching-refs/tags/v`])) ?? [])
}

async function releaseRun(repo, tag) {
  const runs = await ghJson(['run', 'list', '--repo', repo, '--workflow', WORKFLOW, '--branch', tag,
    '--json', 'databaseId,status,conclusion,url', '--limit', '1'])
  return runs?.[0] ?? null
}

function watchRun(repo, id) {
  live('gh', ['run', 'watch', String(id), '--repo', repo, '--interval', '30', '--exit-status'])
}

/**
 * Finishes the release of the newest tag: waits for its run, or runs its failed jobs again (for
 * example the gem job, after a pending publisher was missing).
 */
async function finishRelease(repo, tag) {
  if (!tag) throw new Error(`${repo} has no v* tag: the release stopped before its tag. Run the script again.`)
  let run = null
  await waitFor(`the ${WORKFLOW} run of ${tag}`, async () => (run = await releaseRun(repo, tag)), { minutes: 5, every: 10 })
  if (run.status === 'completed' && run.conclusion !== 'success') {
    console.log(`  The run of ${tag} failed: ${run.url}. Run its failed jobs again.`)
    live('gh', ['run', 'rerun', String(run.databaseId), '--repo', repo, '--failed'])
    await sleep(10_000)
  }
  if (run.status !== 'completed' || run.conclusion !== 'success') watchRun(repo, run.databaseId)
}

/** release.sh of the oss-release skill, in the checkout of the repo. Then wait for the tag run. */
async function releaseWithSkill(repo, mergeBranch) {
  const script = join(OSS, 'release.sh')
  if (!existsSync(script)) throw new Error(`no ${script}: install the oss-release skill`)
  const before = await latestTag(repo)
  live('bash', [script, '--repo', repo, '--gh-user', GH_USER, ...(mergeBranch ? ['--merge', mergeBranch] : [])], { cwd: checkouts()[repo] })
  let tag = before
  await waitFor(`a new tag in ${repo}`, async () => (tag = await latestTag(repo)) !== before, { minutes: 10, every: 15 })
  await finishRelease(repo, tag)
}

// ---- the steps ----

const repoName = (repo) => repo.split('/')[1]

/** RubyGems.org pending publishers for each gem that is not on RubyGems.org. */
async function gemPublishers(ctx, repo, gems) {
  const todoGems = await missing(gems, gemExists)
  if (!todoGems.length) return
  const page = await ctx.browser.page()
  for (const gem of todoGems) {
    await rubygemsAddPending(page, { gem, owner: GH_USER, repo: repoName(repo), workflow: WORKFLOW, environment: GEM_ENV, askPassword })
  }
}

function mergeStep(name, repo, n, what) {
  return {
    name,
    title: `merge ${repo}#${n} (${what})`,
    npm: false,
    async check() {
      const pr = await prView(repo, n)
      return { done: pr.state === 'MERGED', note: pr.state.toLowerCase() }
    },
    run: () => mergePr(repo, n),
  }
}

function pagesStep(name, repo) {
  return {
    name,
    title: `GitHub Pages from GitHub Actions for ${repo}`,
    async check() {
      const pages = await ghJson(['api', `repos/${repo}/pages`])
      return { done: pages?.build_type === 'workflow', note: pages ? `build_type ${pages.build_type}` : 'off' }
    },
    async run() {
      const pages = await ghJson(['api', `repos/${repo}/pages`])
      live('gh', ['api', '-X', pages ? 'PUT' : 'POST', `repos/${repo}/pages`, '-f', 'build_type=workflow'])
      // A run of pages.yml that failed while Pages was off can run again now.
      const runs = await ghJson(['run', 'list', '--repo', repo, '--workflow', 'pages.yml', '--limit', '1', '--json', 'databaseId,conclusion'])
      if (runs?.[0]?.conclusion === 'failure') live('gh', ['run', 'rerun', String(runs[0].databaseId), '--repo', repo, '--failed'])
    },
  }
}

/** True when one of the steps uses npm. A step with `npm: false` needs no npm login. */
export function needsNpm(list) {
  return list.some((s) => s.npm !== false)
}

export function steps(opts) {
  const v = opts.nativeVersion
  return [
    mergeStep('site-kit', SITE_REPO, 46, 'the kit names the RubyGems.org owner'),
    mergeStep('dovetail-kit', DOVETAIL, 8, 'that kit in Dovetail'),
    {
      name: 'dovetail-publishers',
      title: 'pending trusted publishers on RubyGems.org for dovetail and dovetail-rails',
      // The gems exist only after the release, so the next step checks the result.
      checkAfter: false,
      async check() {
        const left = await missing(DOVETAIL_GEMS, gemExists)
        return { done: !left.length, note: left.length ? `not on RubyGems.org: ${left.join(', ')}` : 'the gems are on RubyGems.org' }
      },
      run: (ctx) => gemPublishers(ctx, DOVETAIL, DOVETAIL_GEMS),
    },
    {
      name: 'dovetail-gems',
      title: 'a Dovetail patch release, so its gem job makes dovetail and dovetail-rails',
      async check() {
        const left = await missing(DOVETAIL_GEMS, gemExists)
        return { done: !left.length, note: left.length ? `not on RubyGems.org: ${left.join(', ')}` : '' }
      },
      async run() {
        const tag = await latestTag(DOVETAIL)
        // A tag whose release.yml names the owner is a release of the fixed kit: finish that one.
        if (tag && hasOwnerInput(await ghFile(DOVETAIL, tag, `.github/workflows/${WORKFLOW}`))) {
          await finishRelease(DOVETAIL, tag)
        } else {
          const branch = 'release-notes/dovetail-gems'
          const packages = await npmPackages(DOVETAIL, 'main')
          if (!(await openPr(DOVETAIL, branch))) {
            const wt = worktree(DOVETAIL, 'main', { branch })
            try {
              writeFileSync(join(wt.dir, '.changeset/rubygems-gems.md'), changeset(packages, 'patch',
                'Publish the Ruby gems `dovetail` and `dovetail-rails` to RubyGems.org with trusted publishing.'))
              wt.git('add', '.changeset/rubygems-gems.md')
              wt.git('commit', '-q', '-m', 'Add a patch changeset: the release publishes the Dovetail gems')
              wt.push(branch, { force: true })
            } finally { wt.remove() }
            await createPr(DOVETAIL, {
              base: 'main', head: branch, title: 'Release the Dovetail gems',
              body: 'A patch release. Its tag runs the gem job of release.yml, which now names the RubyGems.org owner. ' +
                'So RubyGems.org creates `dovetail` and `dovetail-rails` through their pending trusted publishers.',
            })
          }
          await releaseWithSkill(DOVETAIL, branch)
        }
        await waitFor('the Dovetail gems on RubyGems.org', async () => !(await missing(DOVETAIL_GEMS, gemExists)).length, { minutes: 10 })
      },
    },
    mergeStep('foreman-kit', FOREMAN, 2, 'the RubyGems.org owner, and ship-foreman.sh'),
    {
      name: 'foreman-vendor',
      title: 'foreman#3: lock the Dovetail gems from RubyGems.org, then merge it',
      async check() {
        const pr = await prView(FOREMAN, 3)
        return { done: pr.state === 'MERGED', note: `${pr.state.toLowerCase()}${pr.isDraft ? ', draft' : ''}` }
      },
      async run() {
        const pr = await prView(FOREMAN, 3)
        let sha
        if (pr.state === 'OPEN') {
          const left = await missing(DOVETAIL_GEMS, gemExists)
          if (left.length) throw new Error(`not on RubyGems.org yet: ${left.join(', ')}. Do the step dovetail-gems first.`)
          const wt = worktree(FOREMAN, pr.headRefName, { branch: `ship-bench/${pr.headRefName}` })
          try {
            for (const gem of FOREMAN_GEMS) bundleLock(join(wt.dir, 'ruby', gem))
            if (wt.git('status', '--porcelain')) {
              wt.git('add', ...FOREMAN_GEMS.map((gem) => `ruby/${gem}/Gemfile.lock`))
              wt.git('commit', '-q', '-m', 'Lock the Dovetail gems from RubyGems.org')
              sha = wt.git('rev-parse', 'HEAD')
              wt.push(pr.headRefName)
            }
          } finally { wt.remove() }
        }
        await mergePr(FOREMAN, 3, sha)
      },
    },
    {
      name: 'foreman-versions',
      title: `the version of the Foreman gems and of foreman-fastapi (${v}; set it with --native-version)`,
      async check() {
        const gem = gemVersion((await ghFile(FOREMAN, FOREMAN_BRANCH, GEM_VERSION_FILE)) ?? '')
        const py = pyprojectVersion((await ghFile(FOREMAN, FOREMAN_BRANCH, PYPROJECT)) ?? '')
        return { done: released(gem) && released(py), note: `gems ${gem}, foreman-fastapi ${py}` }
      },
      run: () => shipBranch(FOREMAN, FOREMAN_BRANCH, `release/foreman-native-${v}`, {
        title: `Set the version of the gems and of foreman-fastapi to ${v}`,
        body: `ADR 0190: the maintainer sets these versions before the first release. ${v} is the version that ` +
          'the changeset of the first release gives the npm packages.',
        change(dir) {
          const edit = (path, fn) => writeFileSync(join(dir, path), fn(readFileSync(join(dir, path), 'utf8')))
          edit(GEM_VERSION_FILE, (t) => setGemVersion(t, v))
          edit(PYPROJECT, (t) => setPyprojectVersion(t, v))
          // Each Gemfile.lock names the version of the gems of this repo.
          for (const gem of FOREMAN_GEMS) bundleLock(join(dir, 'ruby', gem))
          return `Set the version of the gems and of foreman-fastapi to ${v}`
        },
      }),
    },
    {
      name: 'npm-orgs',
      // The org check uses the registry, and you create an org in the browser.
      npm: false,
      title: 'the npm orgs foreman-ts and till-ts',
      async check() {
        const left = await missing(['foreman-ts', 'till-ts'], npmOrgExists)
        return { done: !left.length, note: left.length ? `missing: ${left.join(', ')}` : '' }
      },
      async run(ctx) {
        for (const org of await missing(['foreman-ts', 'till-ts'], npmOrgExists)) {
          const page = await ctx.browser.page()
          await page.goto('https://www.npmjs.com/org/create')
          console.log(`  In the browser window, create the npm org "${org}" (the free plan: public packages). The script waits.`)
          await waitFor(`the npm org ${org}`, async () => npmOrgExists(org), { minutes: 20, every: 5 })
          ok(`npm org ${org}`)
        }
      },
    },
    {
      name: 'foreman-npm',
      title: 'scripts/setup-foreman.sh: claim each npm name of Foreman, and set trust',
      async check() {
        const { names, missing: left } = await notOnNpm(FOREMAN, FOREMAN_BRANCH)
        return { done: !left.length, note: `${names.length - left.length} of ${names.length} names on npm` }
      },
      async run() {
        const wt = worktree(FOREMAN, FOREMAN_BRANCH)
        try { live('bash', ['scripts/setup-foreman.sh'], { cwd: wt.dir }) } finally { wt.remove() }
      },
    },
    pagesStep('foreman-pages', FOREMAN),
    {
      name: 'foreman-publishers',
      title: 'pending trusted publishers: foreman-harness, foreman-rails (RubyGems.org), foreman-fastapi (PyPI)',
      checkAfter: false,
      async check() {
        const left = [...(await missing(FOREMAN_GEMS, gemExists)), ...(await missing(['foreman-fastapi'], pypiExists))]
        return { done: !left.length, note: left.length ? `not released yet: ${left.join(', ')}` : '' }
      },
      async run(ctx) {
        await gemPublishers(ctx, FOREMAN, FOREMAN_GEMS)
        if (!(await pypiExists('foreman-fastapi'))) {
          await pypiAddPending(await ctx.browser.page(), {
            project: 'foreman-fastapi', owner: GH_USER, repo: repoName(FOREMAN), workflow: WORKFLOW, environment: PYPI_ENV, askPassword,
          })
        }
      },
    },
    {
      name: 'foreman-ship',
      title: 'scripts/ship-foreman.sh: release Foreman, merge the Jig PR, update the site',
      async check() {
        const npm = await npmLatest('@foreman-ts/core')
        const left = [...(await missing(FOREMAN_GEMS, gemExists)), ...(await missing(['foreman-fastapi'], pypiExists))]
        return { done: released(npm) && !left.length, note: `npm ${npm ?? 'none'}${left.length ? `; missing ${left.join(', ')}` : ''}` }
      },
      async run() {
        if (released(await npmLatest('@foreman-ts/core'))) {
          // The release happened, and a gem or the wheel is missing: finish the run of the tag.
          await finishRelease(FOREMAN, await latestTag(FOREMAN))
        } else {
          const wt = worktree(FOREMAN, FOREMAN_BRANCH)
          try {
            live('bash', [join(wt.dir, 'scripts/ship-foreman.sh')], { env: { ...process.env, FOREMAN_DIR: wt.dir } })
          } finally { wt.remove() }
          await finishRelease(FOREMAN, await latestTag(FOREMAN))
        }
        const left = async () => [...(await missing(FOREMAN_GEMS, gemExists)), ...(await missing(['foreman-fastapi'], pypiExists))]
        await waitFor('the Foreman gems and foreman-fastapi', async () => !(await left()).length, { minutes: 10 })
      },
    },
    {
      name: 'till-npm',
      title: 'claim each npm name of Till (scripts/release-kit/claim.mjs)',
      async check() {
        const { names, missing: left } = await notOnNpm(TILL, 'main')
        return { done: !left.length, note: `${names.length - left.length} of ${names.length} names on npm` }
      },
      async run() {
        const { missing: left } = await notOnNpm(TILL, 'main')
        const wt = worktree(TILL, 'main')
        try {
          for (const name of left) live('node', ['scripts/release-kit/claim.mjs', name, '--yes'], { cwd: wt.dir })
        } finally { wt.remove() }
      },
    },
    pagesStep('till-pages', TILL),
    {
      name: 'till-release',
      title: 'release Till (release.sh of the oss-release skill)',
      async check() {
        const npm = await npmLatest('@till-ts/core')
        return { done: released(npm), note: `npm ${npm ?? 'none'}` }
      },
      async run() {
        // A tag of the version on main is a release that started: finish it. Else release.
        const tag = await latestTag(TILL)
        const { version } = JSON.parse(await ghFile(TILL, 'main', 'packages/core/package.json'))
        if (tag === `v${version}`) await finishRelease(TILL, tag)
        else await releaseWithSkill(TILL)
        await waitFor('@till-ts/core on npm', async () => released(await npmLatest('@till-ts/core')), { minutes: 10 })
      },
    },
    {
      name: 'site-update',
      npm: false,
      title: 'release-workbench.sh --no-release: Foreman and Till become shipped tools on the site',
      async check() {
        const tools = (await ghFile(SITE_REPO, 'master', '_tests/tools.mjs')) ?? ''
        const family = (await ghFile(SITE_REPO, 'master', 'ember-workbench/footer/family.json')) ?? ''
        const states = ['foreman', 'till'].map((id) => `${id} ${toolStatus(tools, id)}${family.includes(`"slug": "${id}"`) ? '' : ' (not in family.json)'}`)
        const done = ['foreman', 'till'].every((id) => toolStatus(tools, id) === 'shipped' && family.includes(`"slug": "${id}"`))
        return { done, note: states.join(', ') }
      },
      async run() {
        // ship-foreman.sh merges these PRs. Merge each one that is still open.
        for (const repo of ['joegaudet/jig', SITE_REPO]) {
          const pr = await openPr(repo, 'feat/joe/foreman')
          if (pr) await mergePr(repo, pr.number)
        }
        // The site prompt changes a tool to shipped only when its docs answer.
        for (const slug of ['foreman', 'till']) {
          await waitFor(`https://joegaudet.com/${slug}/`, async () => (await status(`https://joegaudet.com/${slug}/`)) === 200, { minutes: 20, every: 30 })
        }
        live('bash', [join(HERE, 'release-workbench.sh'), '--no-release'])
      },
    },
    {
      name: 'till-footer',
      npm: false,
      title: '"slug": "till" in workbench-footer.json of Till',
      async check() {
        const slug = JSON.parse((await ghFile(TILL, 'main', 'workbench-footer.json')) ?? '{}').slug
        return { done: slug === 'till', note: `slug ${JSON.stringify(slug ?? null)}` }
      },
      run: () => shipBranch(TILL, 'main', 'chore/workbench-footer-slug', {
        title: 'Show Till as a tool of the Ember Workbench in the footer',
        body: 'Till is released and is in `family.json` of the Workbench. The footer now gets its name and its gem from there.',
        async change(dir) {
          // site-update put till in family.json of the site (master), so copy it from there.
          // The footer kit of the site on master: site-update put till in its family.json.
          const kit = mkdtempSync(join(tmpdir(), 'workbench-footer-'))
          for (const name of ['README.md', 'family.json', 'footer.css', 'footer.mjs']) {
            const text = await ghFile(SITE_REPO, 'master', `ember-workbench/footer/${name}`)
            if (text === null || text === undefined) throw new Error(`no ember-workbench/footer/${name} on master of ${SITE_REPO}`)
            writeFileSync(join(kit, name), text)
          }
          if (!readFileSync(join(kit, 'family.json'), 'utf8').includes('"slug": "till"')) {
            throw new Error('family.json of the site has no till. Run the site-update step first.')
          }
          tillFooter(dir, kit)
          return 'Show Till as a tool of the Ember Workbench in the footer'
        },
      }),
    },
    {
      name: 'site-repos',
      npm: false,
      title: 'joegaudet/foreman in repos.txt, so release-workbench.sh releases it',
      async check() {
        const text = (await ghFile(SITE_REPO, 'master', 'ember-workbench/_release/repos.txt')) ?? ''
        return { done: text.split('\n').some((line) => line.trim().startsWith(`${FOREMAN}:`)), note: '' }
      },
      run: () => shipBranch(SITE_REPO, 'master', 'chore/repos-foreman', {
        title: 'Release Foreman with the other Workbench tools',
        body: 'Foreman shipped with `ship-foreman.sh`. Now `release-workbench.sh` releases it with the other tools.',
        change(dir) {
          const file = join(dir, 'ember-workbench/_release/repos.txt')
          writeFileSync(file, enableRepo(readFileSync(file, 'utf8'), FOREMAN))
          return 'Release Foreman with the other Workbench tools'
        },
      }),
    },
  ]
}

function preflight() {
  if (!process.env.GH_TOKEN) {
    const token = call('gh', ['auth', 'token', '--user', GH_USER])
    if (token.status === 0 && token.stdout) process.env.GH_TOKEN = token.stdout
  }
}

function tools(left) {
  const problems = []
  if (call('gh', ['api', 'user', '--jq', '.login']).stdout !== GH_USER) problems.push(`gh is not logged in as ${GH_USER} (gh auth login)`)
  const npm = call('npm', ['--version'])
  if (npm.status !== 0 || !atLeast(npm.stdout)) problems.push('npm must be 11.15.0 or later (npm install -g npm@latest)')
  else if (needsNpm(left) && call('npm', ['whoami']).status !== 0) problems.push('npm has no login (npm login)')
  if (call('bundle', ['--version']).status !== 0) problems.push('no Bundler (gem install bundler)')
  if (!existsSync(join(OSS, 'release.sh'))) problems.push(`no oss-release skill at ${OSS}`)
  for (const [repo, dir] of Object.entries(checkouts())) {
    if (!existsSync(join(dir, '.git'))) problems.push(`no checkout of ${repo} at ${dir} (set ${repoName(repo).toUpperCase()}_DIR)`)
  }
  return problems
}

async function ask(question) {
  if (!process.stdin.isTTY) return false
  const rl = createInterface({ input: process.stdin, output: process.stdout })
  try { return /^y(es)?$/i.test((await rl.question(question)).trim()) } finally { rl.close() }
}

/**
 * Asks in the terminal for the password of a site that checks it again, with no echo. The browser
 * step types it in the page. The script does not store it.
 */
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

async function main(argv) {
  const opts = parseArgs(argv)
  if (opts.help) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].replace(/^#!.*\n/, '').replace(/^\/\/ ?/gm, ''))
    return 0
  }
  preflight()
  const all = steps(opts)
  const names = all.map((s) => s.name)
  for (const name of opts.only ?? []) if (!names.includes(name)) throw new Error(`no step "${name}". The steps are: ${names.join(', ')}`)
  const chosen = opts.only ? all.filter((s) => opts.only.includes(s.name)) : all

  say('The state of each step')
  const states = []
  for (const s of chosen) {
    // A check that cannot run (no network, no access) does not stop the list.
    const state = await s.check().catch((e) => ({ done: false, note: `cannot check: ${e.message.split('\n').pop()}` }))
    states.push(state)
    const line = `${s.name.padEnd(20)} ${s.title}${state.note ? `  \x1b[2m(${state.note})\x1b[0m` : ''}`
    if (state.done) ok(line)
    else todo(line)
  }
  const left = chosen.filter((s, i) => !states[i].done)
  if (!left.length) { console.log('\nEach step is done.'); return 0 }
  if (opts.check) { console.log(`\n${left.length} steps to do. Run the script without --check to do them.`); return 0 }

  const problems = tools(left)
  if (problems.length) throw new Error(`fix these first:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  if (!opts.yes && !(await ask(`\nDo the ${left.length} steps in order? Some merge PRs and publish packages. [y/N] `))) {
    console.log('Nothing done.')
    return 1
  }

  const ctx = { browser: lazyBrowser({ channel: opts.browser }) }
  try {
    for (const s of chosen) {
      // An earlier step can change the state of a later one, so look again first.
      const state = await s.check()
      if (state.done) continue
      say(`${s.name}: ${s.title}`)
      await s.run(ctx)
      if (s.checkAfter !== false) {
        // The registries can show a new package a minute after its publish.
        let after = await s.check()
        const end = Date.now() + 3 * 60_000
        while (!after.done && Date.now() < end) { await sleep(15_000); after = await s.check() }
        if (!after.done) throw new Error(`the step ${s.name} ran, but it is not done yet${after.note ? ` (${after.note})` : ''}. Run the script again later.`)
      }
      ok(s.name)
    }
  } finally {
    await ctx.browser.close()
  }
  console.log('\n\x1b[1;32mDone.\x1b[0m Foreman and Till are released, and the site shows them.')
  return 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try { process.exitCode = await main(process.argv.slice(2)) } catch (e) {
    console.error(`\x1b[1;31m✗ ${e.message}\x1b[0m`)
    process.exitCode = 1
  }
}
