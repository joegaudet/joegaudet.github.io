#!/usr/bin/env node
// Makes release.yml in each Workbench repo the trusted publisher of the packages of that repo.
// Then a v* tag publishes them with OIDC, and no token is stored anywhere.
//
//   trust-publishers.mjs [--check] [--open] [<tool>...]
//
//   --check   show what is missing, and change nothing
//   --open    open the RubyGems.org and PyPI forms in the browser
//   <tool>    only these tools (the names in repos.txt); with no name, all the tools
//
// npm: for each package with no trusted publisher, `npm trust github` adds one. Run the script
// in your own terminal tab. npm asks for 2FA. On the 2FA page, you can skip 2FA for 5 minutes.
// That is enough for about 80 packages, so npm can ask again. npm refuses a token that bypasses
// 2FA here: log in with `npm login`, and do not use such a token in this shell.
//
// RubyGems.org and PyPI have no API that adds a trusted publisher. For each gem and each PyPI
// project, the script prints the link to the form and the values to type. It cannot see which
// publishers are there already, so it prints all of them. Skip the ones that you added.
//
// The packages come from main on GitHub: packages/*/package.json (npm),
// python/*/pyproject.toml (PyPI) and ruby/*/*.gemspec (RubyGems.org).
import { spawnSync } from 'node:child_process'
import { readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findTool, parseRepos } from './workbench.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const WORKFLOW = 'release.yml'
// The jobs of release.yml that publish to PyPI and RubyGems.org run in the environment `release`
// (ENVIRONMENT in release-kit/registry.mjs). The trusted publisher must name the same environment.
export const PYPI_ENV = 'release'
export const GEM_ENV = 'release'
// `npm trust` needs npm 11.15.0 or later.
const NPM_MIN = [11, 15, 0]

// ---- pure helpers (tested in trust-publishers.test.mjs) ----

/** The manifests in the paths of a git tree. */
export function manifests(paths) {
  return {
    npm: paths.filter((p) => /^packages\/[^/]+\/package\.json$/.test(p)),
    pypi: paths.filter((p) => /^python\/[^/]+\/pyproject\.toml$/.test(p)),
    gems: paths.filter((p) => /^ruby\/[^/]+\/[^/]+\.gemspec$/.test(p)),
  }
}

/** The name in the [project] table of a pyproject.toml, or null. */
export function pyprojectName(text) {
  const project = text.split(/^\[/m).find((table) => table.startsWith('project]'))
  return project?.match(/^name\s*=\s*["']([^"']+)["']/m)?.[1] ?? null
}

/** The name that a gemspec sets, or null. */
export function gemspecName(text) {
  return text.match(/\.name\s*=\s*["']([^"']+)["']/)?.[1] ?? null
}

/**
 * What `npm trust list --json` shows for a package: 'none' (no trusted publisher), 'ours' (this
 * repo and release.yml) or 'other' (a different publisher; npm allows only one).
 */
export function trustState(output, repo, file = WORKFLOW) {
  const text = output.trim()
  if (!text || text === '[]' || text === '{}' || text === 'null') return 'none'
  const names = [`"${repo}"`, `"${repo.split('/')[1]}"`]
  return text.includes(file) && names.some((name) => text.includes(name)) ? 'ours' : 'other'
}

/** True when the version (for example "11.21.3") is the minimum or later. */
export function atLeast(version, min = NPM_MIN) {
  const parts = version.trim().split('.').map((n) => parseInt(n, 10))
  for (let i = 0; i < min.length; i++) {
    if ((parts[i] ?? 0) !== min[i]) return (parts[i] ?? 0) > min[i]
  }
  return true
}

// ---- commands ----

const say = (text) => console.log(`\n\x1b[1;36m=== ${text}\x1b[0m`)
const ok = (text) => console.log(`  \x1b[32m✓\x1b[0m ${text}`)
const todo = (text) => console.log(`  \x1b[33m•\x1b[0m ${text}`)
const bad = (text) => console.log(`  \x1b[31m✗\x1b[0m ${text}`)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function call(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts })
  if (r.error) throw new Error(`${cmd} could not start: ${r.error.message}`)
  return { status: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' }
}

function run(cmd, args) {
  const r = call(cmd, args)
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed:\n${r.stderr.trim()}`)
  return r.stdout.trim()
}

async function raw(repo, path) {
  const res = await fetch(`https://raw.githubusercontent.com/${repo}/main/${path}`)
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${repo}/${path}`)
  return res.text()
}

/** The npm packages, PyPI projects and gems that main of the repo publishes. */
async function packagesOf(repo) {
  const tree = JSON.parse(run('gh', ['api', `repos/${repo}/git/trees/main?recursive=1`]))
  const m = manifests(tree.tree.filter((entry) => entry.type === 'blob').map((entry) => entry.path))
  const npm = (await Promise.all(m.npm.map(async (p) => JSON.parse(await raw(repo, p)))))
    .filter((pkg) => !pkg.private && pkg.name)
    .map((pkg) => pkg.name)
  const pypi = await Promise.all(m.pypi.map(async (p) => pyprojectName(await raw(repo, p)) ?? basename(dirname(p))))
  const gems = await Promise.all(m.gems.map(async (p) => gemspecName(await raw(repo, p)) ?? basename(p, '.gemspec')))
  return { npm: npm.sort(), pypi: pypi.sort(), gems: gems.sort() }
}

async function exists(url) {
  const res = await fetch(url)
  if (res.status === 404) return false
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return true
}

function npmCommand() {
  const version = call('npm', ['--version']).stdout
  if (atLeast(version)) return ['npm']
  console.log(`Your npm is ${version.trim()}. \`npm trust\` needs 11.15.0 or later, so the script uses npx npm@11.`)
  return ['npx', '-y', 'npm@11']
}

async function trustNpm(tools, packages, check) {
  say('npm')
  const [npm, ...pre] = npmCommand()
  const who = call(npm, [...pre, 'whoami'])
  if (who.status !== 0) throw new Error('npm has no login here. Run `npm login`, then run this script again.')
  console.log(`Logged in to npm as ${who.stdout.trim()}.`)
  const result = { ok: 0, added: 0, todo: 0, problems: 0 }
  for (const t of tools) {
    console.log(`\n${t.repo} (${packages.get(t).npm.length} packages)`)
    for (const name of packages.get(t).npm) {
      const list = call(npm, [...pre, 'trust', 'list', name, '--json'], { stdio: ['inherit', 'pipe', 'pipe'] })
      if (list.status !== 0) {
        if (/E403/.test(list.stderr)) {
          throw new Error(`npm refused \`npm trust list ${name}\` (403). npm does not accept a token that ` +
            'bypasses 2FA for trust commands. Remove that token from this shell and ~/.npmrc, run `npm login`, ' +
            'then run this script again.')
        }
        bad(`${name}: \`npm trust list\` failed. ${/E404/.test(list.stderr) ? 'The package is not on npm: ' +
          'claim the name with trust-bench.mjs (or claim.mjs of the release kit).' : list.stderr.trim().split('\n').pop()}`)
        result.problems++
        continue
      }
      const state = trustState(list.stdout, t.repo)
      if (state === 'ours') { ok(`${name}`); result.ok++; continue }
      if (state === 'other') {
        bad(`${name} has a different trusted publisher. npm allows only one. Look at it with ` +
          `\`npm trust list ${name}\`, and remove it with \`npm trust revoke ${name} --id <id>\` if it is wrong:\n` +
          list.stdout.trim().replace(/^/gm, '      '))
        result.problems++
        continue
      }
      if (check) { todo(`${name}: no trusted publisher`); result.todo++; continue }
      const add = call(npm, [...pre, 'trust', 'github', name, '--repo', t.repo, '--file', WORKFLOW,
        '--allow-publish', '--yes'], { stdio: 'inherit' })
      if (add.status === 0) { ok(`${name}: added ${t.repo} / ${WORKFLOW}`); result.added++ }
      else { bad(`${name}: \`npm trust github\` failed (see above)`); result.problems++ }
      // npm asks for a pause between calls, so the registry does not limit the rate.
      await sleep(2000)
    }
  }
  return result
}

function openLink(url) {
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open'
  call(opener, [url], { stdio: 'ignore' })
}

async function printForms(tools, packages, open) {
  let count = 0
  for (const t of tools) {
    const [owner, repoName] = t.repo.split('/')
    const { pypi, gems } = packages.get(t)
    if (!pypi.length && !gems.length) continue
    say(`${t.repo}: RubyGems.org and PyPI`)
    for (const name of gems) {
      count++
      const known = await exists(`https://rubygems.org/api/v1/gems/${name}.json`)
      const url = known
        ? `https://rubygems.org/gems/${name}/trusted_publishers`
        : 'https://rubygems.org/profile/oidc/pending_trusted_publishers/new'
      console.log(`\n  Gem ${name}${known ? '' : ' (not on RubyGems.org yet: add a pending publisher)'}`)
      console.log(`    ${url}${known ? '   (click "Create", or use the "Trusted publishers" link on the gem page)' : ''}`)
      if (!known) console.log(`    Gem name:            ${name}`)
      console.log(`    Repository owner:    ${owner}\n    Repository name:     ${repoName}`)
      console.log(`    Workflow filename:   ${WORKFLOW}\n    Environment:         ${GEM_ENV}`)
      if (!known) {
        console.log('    The first push of a new gem also needs the `owner` input (your RubyGems.org account ID)\n' +
          '    on rubygems/configure-rubygems-credentials in release.yml.')
      }
      if (open) openLink(url)
    }
    for (const name of pypi) {
      count++
      const known = await exists(`https://pypi.org/pypi/${name}/json`)
      const url = known
        ? `https://pypi.org/manage/project/${name}/settings/publishing/`
        : 'https://pypi.org/manage/account/publishing/'
      console.log(`\n  PyPI ${name}${known ? '' : ' (not on PyPI yet: add a pending publisher)'}`)
      console.log(`    ${url}   (GitHub tab)`)
      if (!known) console.log(`    PyPI project name:   ${name}`)
      console.log(`    Owner:               ${owner}\n    Repository name:     ${repoName}`)
      console.log(`    Workflow name:       ${WORKFLOW}\n    Environment name:    ${PYPI_ENV}`)
      if (open) openLink(url)
    }
  }
  return count
}

async function main(argv) {
  const flags = new Set(argv.filter((a) => a.startsWith('--')))
  for (const flag of flags) {
    if (!['--check', '--open', '--help'].includes(flag)) throw new Error(`unknown option ${flag}. See --help.`)
  }
  if (flags.has('--help')) {
    console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\nimport ')[0]
      .replace(/^#!.*\n/, '').replace(/^\/\/ ?/gm, ''))
    return 0
  }
  const all = parseRepos(readFileSync(join(HERE, 'repos.txt'), 'utf8'))
  const names = argv.filter((a) => !a.startsWith('--'))
  const tools = names.length ? names.map((name) => findTool(all, name)) : all

  say('Read the packages from GitHub')
  const packages = new Map()
  for (const t of tools) {
    const p = await packagesOf(t.repo)
    packages.set(t, p)
    console.log(`${t.repo.padEnd(28)} npm ${String(p.npm.length).padStart(2)}  PyPI ${p.pypi.length}  gems ${p.gems.length}`)
  }

  const npm = await trustNpm(tools, packages, flags.has('--check'))
  const forms = await printForms(tools, packages, flags.has('--open'))

  say('Summary')
  console.log(`npm: ${npm.ok} already trusted, ${npm.added} added` +
    `${npm.todo ? `, ${npm.todo} to add (run without --check)` : ''}, ${npm.problems} with a problem.`)
  if (forms) console.log(`RubyGems.org and PyPI: ${forms} forms above. Fill in each one that is not done.`)
  return npm.problems ? 1 : 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  try { process.exitCode = await main(process.argv.slice(2)) } catch (e) {
    console.error(`\x1b[1;31m✗ ${e.message}\x1b[0m`)
    process.exitCode = 1
  }
}
