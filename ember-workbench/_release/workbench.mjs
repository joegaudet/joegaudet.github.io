#!/usr/bin/env node
// The Ember Workbench CLI: release one tool or the whole bench, with release notes.
//
//   workbench status                     what each tool has that is not released yet: the npm
//                                        version and the RubyGems version of each gem
//   workbench notes <tool> [--dry-run]   write release notes (Claude makes a draft) as a changeset PR;
//                                        --dry-run shows the changeset and pushes nothing
//   workbench release <tool>             notes, then release the tool, then update the site
//   workbench release --all              notes for each changed tool, release all of them, then the
//                                        bench notes: a GitHub release and the site's Releases page
//
//   --no-notes   release with the changesets that are already on main
//   --admin      merge PRs as an admin, past a required review
//
// The tools are the repos in repos.txt. A tool has npm packages in packages/, gems in
// ruby/<gem>/<gem>.gemspec, or both. A gem version on main that RubyGems does not list is work to
// release, also with no npm change. A tool with no v* tag yet (a first release) is permitted.
//
// The release itself is release.sh and release-all.sh from the oss-release skill (release.sh also
// pushes the gems); the site update is release-workbench.sh next to this file.
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const OSS = join(homedir(), '.claude/skills/oss-release')
const GH_USER = 'joegaudet'
const SITE_REPO = 'joegaudet/joegaudet.github.io'
const BUMPS = ['patch', 'minor', 'major']
const NAMES = { harnessed: 'Harnessed', 'real-enums': 'Real Enums' }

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

export function gemspecPaths(files) {
  return files.split('\n').filter((f) => /^ruby\/[^/]+\/[^/]+\.gemspec$/.test(f))
}

// The name and version of a gem. `read(path)` gives the text of a file in the gem folder, or ''.
// The version is a string, or a constant such as Benchdog::VERSION from a version.rb file.
export function parseGemspec(gemspec, read) {
  const name = gemspec.match(/\.name\s*=\s*["']([^"']+)["']/)?.[1]
  if (!name) throw new Error('no gem name in the gemspec')
  const literal = gemspec.match(/\.version\s*=\s*["']([^"']+)["']/)?.[1]
  if (literal) return { name, version: literal }
  const required = [...gemspec.matchAll(/require_relative\s*\(?\s*["']([^"']+)["']/g)].map((m) => m[1].replace(/(\.rb)?$/, '.rb'))
  for (const file of [...required, `lib/${name.replaceAll('-', '/')}/version.rb`, `lib/${name}/version.rb`]) {
    const version = read(file).match(/VERSION\s*=\s*["']([^"']+)["']/)?.[1]
    if (version) return { name, version }
  }
  throw new Error(`no version for the gem ${name}`)
}

export function rubygemsLatest(json) {
  const version = json ? JSON.parse(json).version : undefined
  return version && version !== 'unknown' ? version : 'unreleased'
}

// `listed` maps each gem name to the versions that RubyGems lists.
export function pendingGems(gems, listed) {
  return gems.filter((g) => !(listed[g.name] ?? []).includes(g.version))
}

// The git ranges since the last tag. With no tag, the log is all of `ref` and the diff starts at
// the empty tree.
export function ranges(tag, ref) {
  return tag ? { log: `${tag}..${ref}`, diff: [tag, ref] } : { log: ref, diff: ['4b825dc642cb6eb9a060e54bf8d69288fbee4904', ref] }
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
  const range = ranges(tag, MAIN)
  const commits = git(t, 'log', range.log, '--no-merges', '--format=%s%n%b%n--')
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

function npmVersion(pkg) {
  if (!pkg) return '-'
  return run('npm', ['view', pkg, 'version', '--prefer-online'], { allowFail: true }) || 'unreleased'
}

// The gems on main, each with the version on main.
function gems(t) {
  fetchMain(t)
  return gemspecPaths(git(t, 'ls-tree', '-r', '--name-only', MAIN, 'ruby/')).map((path) => {
    const dir = dirname(path)
    const show = (file) => run('git', ['-C', t.checkout, 'show', `${MAIN}:${file}`], { allowFail: true })
    return parseGemspec(show(path), (file) => show(posix.join(dir, file)))
  })
}

const rubygems = (path) => run('curl', ['-fsS', `https://rubygems.org/api/v1/versions/${path}`], { allowFail: true })
const gemVersion = (name) => rubygemsLatest(rubygems(`${name}/latest.json`))

function unpublishedGems(t) {
  const list = gems(t)
  const listed = Object.fromEntries(list.map((g) => [g.name, JSON.parse(rubygems(`${g.name}.json`) || '[]').map((v) => v.number)]))
  return pendingGems(list, listed)
}

// The released versions of a tool: npm first, then each gem.
const versions = (t) => [npmVersion(packages(t)[0]), ...gems(t).map((g) => gemVersion(g.name))]

function status() {
  for (const t of tools()) {
    const w = pendingWork(t)
    const [pkg] = packages(t)
    console.log(`${nameOf(t).padEnd(12)} npm ${npmVersion(pkg).padEnd(11)} tag ${(w.tag || '-').padEnd(9)} ` +
      `${String(w.commits.length).padStart(3)} commits since, ${w.changesets.length} changesets waiting`)
    const waiting = unpublishedGems(t).map((g) => g.name)
    for (const g of gems(t)) {
      console.log(`${''.padEnd(12)} gem ${gemVersion(g.name).padEnd(11)} ${g.name}` +
        (waiting.includes(g.name) ? ` (${g.version} on main is not on RubyGems)` : ''))
    }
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
    `\nThe files that changed:\n${git(t, 'diff', '--stat=120', ...w.range.diff, '--', '.', ':!pnpm-lock.yaml').slice(-4000)}`,
  ].join('\n')
  const ask = (p) => run('claude', ['-p', p, '--output-format', 'text'], { cwd: t.checkout, maxBuffer: 1 << 24 })
  const text = ask(prompt)
  const problems = steProblems(text)
  if (!problems.length) return { text, problems }
  const fixed = ask(fixPrompt(text, problems))
  return { text: fixed, problems: steProblems(fixed) }
}

// The STE problems of a text. None when the published @skillsaw/cli has no prose command yet.
function steProblems(text) {
  const r = spawnSync('npx', ['--yes', '@skillsaw/cli', 'prose', 'check', '-'], { input: text, encoding: 'utf8' })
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
  if (!w.commits.length) { console.log(`${nameOf(t)} has no commits since ${w.tag || 'the start'}. No notes to write.`); return null }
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
  const before = Object.fromEntries(all.map((t) => [t.tool, versions(t)]))
  const written = {}
  if (!opts.noNotes) for (const t of all) written[t.tool] = notes(t, branch)

  say('Release the bench')
  live('bash', [join(HERE, 'release-workbench.sh'), '--no-site', '--merge', branch, ...(opts.admin ? ['--admin'] : [])])
  // release-all.sh looks only at npm, so it skips a tool whose only new work is a gem version.
  for (const t of all) {
    if (!unpublishedGems(t).length) continue
    say(`Release the gems of ${nameOf(t)}`)
    live('bash', [join(OSS, 'release.sh'), '--repo', t.repo, '--gh-user', GH_USER, ...(opts.admin ? ['--admin'] : [])], { cwd: t.checkout })
  }

  const released = all
    .map((t) => ({ t, now: versions(t) }))
    .map(({ t, now }) => ({ t, version: now.find((v, i) => v !== before[t.tool][i]) }))
    .filter(({ version }) => version)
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

function main(argv) {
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
  try { main(process.argv.slice(2)) } catch (e) { console.error(`\x1b[1;31m✗ ${e.message}\x1b[0m`); process.exit(1) }
}
