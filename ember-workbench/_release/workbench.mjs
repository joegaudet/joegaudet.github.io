#!/usr/bin/env node
// The Ember Workbench CLI: release one tool or the whole bench, with release notes.
//
//   workbench status                     what each tool has that is not released yet, and the
//                                        version of each PyPI project and gem of the tool
//   workbench notes <tool> [--dry-run]   write release notes (Claude makes a draft) as a changeset PR;
//                                        --dry-run shows the changeset and pushes nothing
//   workbench release <tool>             notes, then release the tool, then update the site
//   workbench release --all              notes for each changed tool, release all of them, then the
//                                        bench notes: a GitHub release and the site's Releases page
//   workbench foreman <args>             the foreman CLI, from @foreman-ts/cli in the current folder
//
//   --no-notes   release with the changesets that are already on main
//   --admin      merge PRs as an admin, past a required review
//
// A plugin adds the commands of a tool as `workbench <name> <args>`. PLUGINS names the module of
// each plugin. The module is found from the current folder up, so install the tool in the repo
// where you use it. Its default export has the contract version 1 (Foreman ADR 0058):
//   { apiVersion: 1, name, version, summary, commands(), run(argv, io?) => exit code }
//
// The tools are the repos in repos.txt. The release itself is release.sh and release-all.sh from
// the oss-release skill; the site update is release-workbench.sh next to this file.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { pypiLatest, rubygemsLatest } from '../release-kit/registry.mjs'
import { skillsawCli } from '../_tree/skillsaw.mjs'
import { gemspecName, manifests, pyprojectName } from './trust-publishers.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const OSS = join(homedir(), '.claude/skills/oss-release')
const GH_USER = 'joegaudet'
const SITE_REPO = 'joegaudet/joegaudet.github.io'
const BUMPS = ['patch', 'minor', 'major']
const NAMES = { harnessed: 'Harnessed', 'real-enums': 'Real Enums' }
export const PLUGINS = { foreman: '@foreman-ts/cli/workbench' }
const PLUGIN_API = 1

// ---- pure helpers (tested in workbench.test.mjs) ----

export function parseRepos(text, home = homedir()) {
  return text
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const [repo, checkout] = line.split(':')
      return { repo, checkout: checkout.replace(/^~(?=\/)/, home), tool: repo.split('/')[1].replace(/^ember-/, '') }
    })
}

export function findTool(tools, name) {
  const want = name.toLowerCase()
  const found = tools.find((t) => t.tool === want || t.repo.split('/')[1] === want)
  if (!found) throw new Error(`no tool "${name}". The tools are: ${tools.map((t) => t.tool).join(', ')}`)
  return found
}

export function parseDraft(text) {
  const lines = text.split('\n').filter((line) => !line.startsWith('#'))
  let bump = 'patch'
  const first = lines.findIndex((line) => line.trim())
  const m = first >= 0 && lines[first].match(/^bump:\s*(\S+)\s*$/)
  if (m) {
    if (!BUMPS.includes(m[1])) throw new Error('bump must be patch, minor or major')
    bump = m[1]
    lines.splice(first, 1)
  }
  const notes = lines.join('\n').trim()
  if (!notes) throw new Error('no release notes')
  return { bump, notes }
}

export function changeset(packages, bump, notes) {
  return `---\n${packages.map((p) => `'${p}': ${bump}`).join('\n')}\n---\n\n${notes}\n`
}

// The problems that `prose check -` of @skillsaw/cli prints, one line each.
export function proseProblems(stdout) {
  return stdout.split('\n').filter((line) => line.startsWith('  - ')).map((line) => line.slice(4))
}

// The prompt that makes Claude write a draft again, with the same facts, with no STE problem.
export function fixPrompt(text, problems) {
  return [
    'These release notes are not ASD-STE100. Write them again with the same facts and the same bump line,',
    'and fix each problem below. Reply with only the bump line and the notes.',
    `\nThe problems:\n${problems.map((p) => `- ${p}`).join('\n')}`,
    `\nThe notes:\n\n${text.trim()}`,
  ].join('\n')
}

// The problems that are left, as help lines at the top of the editor file. parseDraft drops them.
export function steComments(problems) {
  return problems.map((p) => `# STE: ${p}\n`).join('')
}

export function benchNotes(date, entries) {
  const count = entries.length === 1 ? '1 tool changed' : `${entries.length} tools changed`
  const sections = entries.map((e) => `## ${e.name} ${e.version}\n\n${e.notes.trim()}`)
  return [`Ember Workbench release of ${date}. ${count}.`, ...sections].join('\n\n') + '\n'
}

// The plugin in a module, or an error that says what is wrong with its shape.
export function checkPlugin(mod, name) {
  const p = mod?.default
  if (!p) throw new Error(`the ${name} plugin has no default export`)
  if (p.apiVersion !== PLUGIN_API) {
    throw new Error(`the ${name} plugin has apiVersion ${p.apiVersion}, but workbench needs ${PLUGIN_API}`)
  }
  if (p.name !== name) throw new Error(`the plugin has the name "${p.name}", but workbench needs "${name}"`)
  for (const fn of ['commands', 'run']) {
    if (typeof p[fn] !== 'function') throw new Error(`the ${name} plugin has no ${fn}()`)
  }
  return p
}

/**
 * The PyPI projects and the gems in the paths of a git tree: a pyproject.toml in a folder of
 * python/, and a .gemspec in a folder of ruby/. `read(path)` gives the text of a file. With no name in the file, the name is
 * the folder of the project or the file of the gem, as in trust-publishers.mjs.
 */
export function otherPackages(paths, read) {
  const m = manifests(paths)
  return [
    ...m.pypi.map((p) => ({ registry: 'PyPI', name: pyprojectName(read(p)) ?? basename(dirname(p)) })),
    ...m.gems.map((p) => ({ registry: 'RubyGems', name: gemspecName(read(p)) ?? basename(p, '.gemspec') })),
  ]
}

/**
 * The latest version of each package on its registry: 'unreleased' when the registry does not
 * have the name, and 'unknown' when the registry does not answer.
 */
export async function registryVersions(packages, fetch = globalThis.fetch) {
  return Promise.all(
    packages.map(async (p) => {
      try {
        const latest = await (p.registry === 'PyPI' ? pypiLatest : rubygemsLatest)(p.name, fetch)
        return { ...p, version: latest.exists ? latest.version : 'unreleased' }
      } catch {
        return { ...p, version: 'unknown' }
      }
    }),
  )
}

/** The second line of a tool in `workbench status`: its PyPI projects and gems, or null. */
export function registryLine(packages) {
  if (!packages.length) return null
  return `${' '.repeat(13)}${packages.map((p) => `${p.registry} ${p.name} ${p.version}`).join(', ')}`
}

// Finds the module of a plugin from the folder `from` up, then loads and checks it.
export async function loadPlugin(name, from = process.cwd()) {
  const spec = PLUGINS[name]
  const pkg = spec.split('/').slice(0, 2).join('/')
  let file
  try {
    file = createRequire(join(from, 'workbench.cjs')).resolve(spec)
  } catch {
    throw new Error(`no ${spec} in ${from} or a folder above it. Install it: npm i -D ${pkg}`)
  }
  return checkPlugin(await import(pathToFileURL(file).href), name)
}

// ---- commands ----

const say = (text) => console.log(`\n\x1b[1;36m=== ${text}\x1b[0m`)
const today = () => new Date().toISOString().slice(0, 10)
const nameOf = (t) => NAMES[t.tool] ?? t.tool[0].toUpperCase() + t.tool.slice(1)

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts })
  if (r.status !== 0 && !opts.allowFail) {
    throw new Error(`${cmd} ${args.join(' ')} failed${r.stderr ? `:\n${r.stderr.trim()}` : ''}`)
  }
  return (r.stdout ?? '').trim()
}
const git = (t, ...args) => run('git', ['-C', t.checkout, ...args])
const live = (cmd, args, opts = {}) => run(cmd, args, { stdio: 'inherit', ...opts })

function tools() {
  return parseRepos(readFileSync(join(HERE, 'repos.txt'), 'utf8'))
}

// GitHub's main, fetched over HTTPS into a ref of its own: the checkouts name their remotes in
// different ways, and some fetch over SSH with a key of another account.
const MAIN = 'refs/workbench/main'
function fetchMain(t) {
  if (t.fetched) return
  git(t, 'fetch', '-q', '--tags', '--force', `https://github.com/${t.repo}.git`, `+refs/heads/main:${MAIN}`)
  t.fetched = true
}

// The commits on main since the last release tag, and the changesets that wait on main.
function pendingWork(t) {
  fetchMain(t)
  const tag = run('git', ['-C', t.checkout, 'describe', '--tags', '--abbrev=0', '--match', 'v*', MAIN], { allowFail: true })
  const range = tag ? `${tag}..${MAIN}` : MAIN
  const commits = git(t, 'log', range, '--no-merges', '--format=%s%n%b%n--')
    .split('\n--\n')
    .map((c) => c.replace(/\n--$/, '').trim())
    .filter((c) => c && !/^chore(\(deps.*\))?: (version packages|bump)/i.test(c) && !/^chore\(deps/.test(c))
  const changesets = git(t, 'ls-tree', '--name-only', MAIN, '.changeset/')
    .split('\n')
    .filter((f) => f.endsWith('.md') && !f.endsWith('README.md'))
  return { tag, range, commits, changesets }
}

function packages(t) {
  fetchMain(t)
  return git(t, 'ls-tree', '--name-only', MAIN, 'packages/')
    .split('\n')
    .map((dir) => run('git', ['-C', t.checkout, 'show', `${MAIN}:${dir}/package.json`], { allowFail: true }))
    .filter(Boolean)
    .map((json) => JSON.parse(json))
    .filter((p) => !p.private)
    .map((p) => p.name)
}

// The PyPI projects and the gems on main, with their versions on PyPI and RubyGems.org.
function otherVersions(t) {
  fetchMain(t)
  const paths = git(t, 'ls-tree', '-r', '--name-only', MAIN, '--', 'python', 'ruby').split('\n').filter(Boolean)
  return registryVersions(otherPackages(paths, (path) => git(t, 'show', `${MAIN}:${path}`)))
}

function npmVersion(pkg) {
  return run('npm', ['view', pkg, 'version', '--prefer-online'], { allowFail: true }) || 'unreleased'
}

async function status() {
  for (const t of tools()) {
    const w = pendingWork(t)
    const [pkg] = packages(t)
    console.log(`${nameOf(t).padEnd(12)} npm ${npmVersion(pkg).padEnd(11)} tag ${(w.tag || '-').padEnd(9)} ` +
      `${String(w.commits.length).padStart(3)} commits since, ${w.changesets.length} changesets waiting`)
    const line = registryLine(await otherVersions(t))
    if (line) console.log(line)
  }
}

function draft(t, w) {
  const prompt = [
    `Write the release notes for the next release of ${nameOf(t)} (${t.repo}).`,
    'Write in ASD-STE100 Simplified Technical English, as ~/.claude/rules/simplified-technical-english.md says,',
    "and follow the repo's own STE rule if it has one. Write for the users of the packages.",
    'Say what each change does. Do not compare it with what it is not, and do not use dashes to join clauses.',
    'The first line is "bump: patch", "bump: minor" or "bump: major", from semver: major for a change that breaks',
    'users, minor for a new feature, patch for fixes and docs. Then a blank line, then the notes in Markdown:',
    'one list item for each change that users can see, most important first, with code names in backticks.',
    'Leave out CI, dependency bumps, tests and refactors that users cannot see. Do not write a heading.',
    'Reply with only the bump line and the notes.',
    `\nThe changes since ${w.tag || 'the start'}:\n\n${w.commits.join('\n\n')}`,
    `\nThe files that changed:\n${git(t, 'diff', '--stat=120', w.range, '--', '.', ':!pnpm-lock.yaml').slice(-4000)}`,
  ].join('\n')
  const ask = (p) => run('claude', ['-p', p, '--output-format', 'text'], { cwd: t.checkout, maxBuffer: 1 << 24 })
  const text = ask(prompt)
  const problems = steProblems(text)
  if (!problems.length) return { text, problems }
  const fixed = ask(fixPrompt(text, problems))
  return { text: fixed, problems: steProblems(fixed) }
}

// The STE problems of a text, from `prose check` of the skillsaw checkout (../_tree/skillsaw.mjs),
// not from npm. With no checkout or no build, it says so and gives no problems.
function steProblems(text) {
  let cli
  try {
    cli = skillsawCli()
  } catch (e) {
    console.error(`warning: the notes are not checked for STE: ${e.message}`)
    return []
  }
  const r = spawnSync(process.execPath, [cli, 'prose', 'check', '-'], { input: text, encoding: 'utf8' })
  return r.status === 1 ? proseProblems(r.stdout ?? '') : []
}

function edit(t, w, { text, problems }) {
  const dir = mkdtempSync(join(tmpdir(), 'workbench-notes-'))
  const file = join(dir, `${t.tool}-release-notes.md`)
  const waiting = w.changesets.length ? `# Changesets that already wait on main: ${w.changesets.join(', ')}\n` : ''
  writeFileSync(file, `# Release notes for ${nameOf(t)}. Lines that start with "#" are not kept.\n` +
    '# The first line sets the version bump: patch, minor or major.\n' +
    `# Delete all the notes to release ${nameOf(t)} with no new notes.\n${waiting}${steComments(problems)}\n${text.trim()}\n`)
  const editor = process.env.VISUAL || process.env.EDITOR || 'vi'
  live('sh', ['-c', `${editor} "$1"`, 'sh', file])
  const out = readFileSync(file, 'utf8')
  rmSync(dir, { recursive: true, force: true })
  return out
}

// Drafts, edits and opens the notes PR on `branch`. Returns the notes, or null when there are none.
function notes(t, branch, dryRun = false) {
  const open = run('gh', ['pr', 'list', '--repo', t.repo, '--head', branch, '--state', 'open', '--json', 'url', '--jq', '.[0].url'])
  if (open) { console.log(`The notes PR is already open: ${open}`); return prBody(t, branch) }
  const w = pendingWork(t)
  if (!w.commits.length) { console.log(`${nameOf(t)} has no commits since ${w.tag}. No notes to write.`); return null }
  say(`Draft the release notes for ${nameOf(t)} (${w.commits.length} commits since ${w.tag || 'the start'})`)
  let parsed
  try { parsed = parseDraft(edit(t, w, draft(t, w))) } catch (e) {
    if (e.message === 'no release notes') { console.log('No notes. Skipped.'); return null }
    throw e
  }
  if (dryRun) { console.log(changeset(packages(t), parsed.bump, parsed.notes)); return parsed.notes }
  const wt = mkdtempSync(join(tmpdir(), `workbench-${t.tool}-`))
  git(t, 'worktree', 'add', '-q', '-B', branch, wt, MAIN)
  try {
    const file = `.changeset/workbench-${today()}.md`
    writeFileSync(join(wt, file), changeset(packages(t), parsed.bump, parsed.notes))
    run('git', ['-C', wt, 'add', file])
    run('git', ['-C', wt, 'commit', '-q', '-m', `Add the release notes of ${today()}`, '-m', parsed.notes])
    const token = process.env.GH_TOKEN
    run('git', ['-C', wt, '-c', 'credential.helper=', '-c',
      `credential.helper=!f(){ echo username=x-access-token; echo password=${token}; }; f`,
      'push', '-q', '-f', `https://github.com/${t.repo}.git`, `${branch}:${branch}`])
    const url = run('gh', ['pr', 'create', '--repo', t.repo, '--base', 'main', '--head', branch,
      '--title', `Release notes for the next ${nameOf(t)} release`,
      '--body', `${parsed.notes}\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)`])
    console.log(url)
  } finally {
    git(t, 'worktree', 'remove', '--force', wt)
    run('git', ['-C', t.checkout, 'branch', '-D', branch], { allowFail: true })
  }
  return parsed.notes
}

function prBody(t, branch) {
  const body = run('gh', ['pr', 'view', branch, '--repo', t.repo, '--json', 'body', '--jq', '.body'])
  return body.replace(/\n*🤖 Generated with.*$/s, '').trim()
}

function releaseOne(t, opts) {
  const branch = `release-notes/${t.tool}-${today().replaceAll('-', '')}`
  const hasNotes = !opts.noNotes && notes(t, branch)
  say(`Release ${nameOf(t)}`)
  live('bash', [join(OSS, 'release.sh'), '--repo', t.repo, '--gh-user', GH_USER,
    ...(hasNotes ? ['--merge', branch] : []), ...(opts.admin ? ['--admin'] : [])], { cwd: t.checkout })
  live('bash', [join(HERE, 'release-workbench.sh'), '--no-release'])
}

function releaseAll(opts) {
  const date = today()
  const branch = `release-notes/bench-${date.replaceAll('-', '')}`
  const all = tools()
  const before = Object.fromEntries(all.map((t) => [t.tool, npmVersion(packages(t)[0])]))
  const written = {}
  if (!opts.noNotes) for (const t of all) written[t.tool] = notes(t, branch)

  say('Release the bench')
  live('bash', [join(HERE, 'release-workbench.sh'), '--no-site', '--merge', branch, ...(opts.admin ? ['--admin'] : [])])

  const released = all
    .map((t) => ({ t, version: npmVersion(packages(t)[0]) }))
    .filter(({ t, version }) => version !== before[t.tool])
    .map(({ t, version }) => ({ tool: t.tool, name: nameOf(t), version,
      notes: written[t.tool] || `See the [changelog](https://github.com/${t.repo}/releases/tag/v${version}).` }))
  if (!released.length) { console.log('No tool has a new version on npm. There is no bench release.'); return }

  const tag = `bench-${date}`
  const dir = mkdtempSync(join(tmpdir(), 'workbench-bench-'))
  const file = join(dir, `${tag}.md`)
  writeFileSync(file, benchNotes(date, released))
  console.log(readFileSync(file, 'utf8'))

  say('Update the site, with the bench notes on the Releases page')
  live('bash', [join(HERE, 'release-workbench.sh'), '--no-release', '--bench-notes', file])

  say(`GitHub release ${tag}`)
  if (run('gh', ['release', 'view', tag, '--repo', SITE_REPO, '--json', 'url', '--jq', '.url'], { allowFail: true })) {
    console.log(`${tag} is already on GitHub.`)
  } else {
    live('gh', ['release', 'create', tag, '--repo', SITE_REPO, '--target', 'master',
      '--title', `Ember Workbench ${date}`, '--notes-file', file])
  }
  rmSync(dir, { recursive: true, force: true })
}

async function main(argv) {
  // A plugin gets all of its arguments, flags too, and needs no GitHub token.
  if (Object.hasOwn(PLUGINS, argv[0])) {
    process.exitCode = await (await loadPlugin(argv[0])).run(argv.slice(1))
    return
  }
  const flags = new Set(argv.filter((a) => a.startsWith('--')))
  const [cmd, name] = argv.filter((a) => !a.startsWith('--'))
  const known = new Set(['--all', '--no-notes', '--admin', '--dry-run'])
  for (const f of flags) if (!known.has(f)) throw new Error(`unknown option ${f}`)
  const opts = { noNotes: flags.has('--no-notes'), admin: flags.has('--admin') }
  process.env.GH_TOKEN ||= run('gh', ['auth', 'token', '--user', GH_USER])

  if (cmd === 'status') return status()
  if (cmd === 'notes' && name) {
    const t = findTool(tools(), name)
    return notes(t, `release-notes/${t.tool}-${today().replaceAll('-', '')}`, flags.has('--dry-run'))
  }
  if (cmd === 'release' && flags.has('--all')) return releaseAll(opts)
  if (cmd === 'release' && name) return releaseOne(findTool(tools(), name), opts)
  console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0].replace(/^#!.*\n/, '').replace(/^\/\/ ?/gm, ''))
  process.exitCode = cmd ? 2 : 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === (await import('node:fs')).realpathSync(process.argv[1])) {
  try { await main(process.argv.slice(2)) } catch (e) { console.error(`\x1b[1;31m✗ ${e.message}\x1b[0m`); process.exit(1) }
}
