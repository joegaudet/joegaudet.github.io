#!/usr/bin/env node
//
// Make one npm token for the Ember Workbench, and save it where a release needs it: the NPM_TOKEN
// secret of each Workbench repo, and a token file on this computer. Run it in your own terminal.
//
//   node ember-workbench/release-kit/token.mjs                  # dry run: the token and the repos
//   node ember-workbench/release-kit/token.mjs --yes            # make the token, then save it
//   node ember-workbench/release-kit/token.mjs --yes --paste    # save a token from npmjs.com
//   node ember-workbench/release-kit/token.mjs --remove --yes   # delete the secrets and the file
//
// The token does not show on the screen, and it is not in an argument, a log, the shell history or
// a file in a repo. `npm token create` runs in a terminal of its own (script(1)), so npm can ask
// for your password and 2FA. This script reads the token from that terminal, and shows the rest of
// the output with the token masked. gh reads the token on stdin.
//
// Options:
//   --stage-only        a token that can only stage (`npm stage publish`); you approve each release
//                       on npmjs.com. The default token publishes directly, with 2FA bypass.
//   --expires DAYS      the life of the token (default 30)
//   --repo OWNER/NAME   one more repo (repeat it); dovetail is in the list already
//   --only OWNER/NAME   only this repo (repeat it)
//   --no-local          do not write the token file on this computer
//   --local-file PATH   the token file (default ~/.config/ember-workbench/npmrc)
//   --family FILE       the list of tools (default ../footer/family.json)
//   --owner NAME        the owner of the repos (default joegaudet)
//
// The repos: each tool of family.json, and EXTRA_REPOS. Each repo gets the repo secret NPM_TOKEN.
// An environment that has an NPM_TOKEN secret gets the new token too, because an environment
// secret wins over a repo secret, and an old token there would hide the new one.
//
// The kit's release.yml gives NPM_TOKEN to npm as NODE_AUTH_TOKEN. npm tries OIDC first, and uses
// the token only when the OIDC exchange fails. A workflow that does not read NPM_TOKEN does not
// use it.
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { NPM } from './registry.mjs'

export const SECRET = 'NPM_TOKEN'
// Repos that publish to npm, and are not in family.json yet.
export const EXTRA_REPOS = ['joegaudet/dovetail']

const configDir = () => join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'ember-workbench')
export const defaultLocalFile = () => join(configDir(), 'npmrc')
const stateFile = () => join(configDir(), 'npm-token.json')

export function targetRepos({ family, owner = 'joegaudet', extra = EXTRA_REPOS, only = null }) {
  const repos = [...new Set([...family.tools.map(tool => `${owner}/${tool.slug}`), ...extra])]
  if (!only?.length) return repos
  for (const repo of only) if (!repos.includes(repo)) throw new Error(`not a Workbench repo: ${repo} (add it with --repo)`)
  return repos.filter(repo => only.includes(repo))
}

export function tokenSettings({ stageOnly = false, expires = 30, date = new Date(), repos }) {
  if (!Number.isInteger(expires) || expires < 1) throw new Error('--expires: give a whole number of days, 1 or more')
  return {
    name: `ember-workbench-${date.toISOString().slice(0, 10)}`,
    description: `Ember Workbench releases: the ${SECRET} secret of ${repos} repos. Made by release-kit/token.mjs.`,
    expires,
    permission: stageOnly ? 'read-write-stage-only' : 'read-write',
    // A stage needs no 2FA. Only a direct publish from CI needs the bypass.
    bypass2fa: !stageOnly,
  }
}

export const createArgs = settings => [
  'token',
  'create',
  '--name',
  settings.name,
  '--token-description',
  settings.description,
  '--expires',
  String(settings.expires),
  '--packages-all',
  '--packages-and-scopes-permission',
  settings.permission,
  ...(settings.bypass2fa ? ['--bypass-2fa'] : []),
]

// npm asks for 2FA only when its stdin and stdout are a terminal (otplease in lib/utils/auth.js).
// script(1) gives it one, and gives this script the output. macOS (BSD) and util-linux differ.
const quote = arg => `'${String(arg).replaceAll("'", `'\\''`)}'`
export const ptyCommand = (platform, argv) =>
  platform === 'darwin'
    ? { file: 'script', args: ['-q', '/dev/null', ...argv] }
    : { file: 'script', args: ['-q', '-e', '-c', argv.map(quote).join(' '), '/dev/null'] }

// Shows the output of npm as it comes, with each token masked. A prompt has no newline, so a part
// line shows at once, unless it can be the start of a token line: that part waits for its newline.
const TOKEN_LINE = 'Created token'
export function maskStream(write) {
  let pending = ''
  let token = null
  let expires = null
  const scrub = line => {
    const plain = line.replace(/\x1b\[[0-9;]*m/g, '')
    const found = /Created token\s+(npm_[A-Za-z0-9]+)/.exec(plain)
    if (found) token = found[1]
    const until = /^\s*expires:\s*(\S+)/.exec(plain)
    if (until) expires = until[1]
    return line.replace(/npm_[A-Za-z0-9]+/g, 'npm_****')
  }
  const mayHoldToken = text => {
    const start = text.replace(/^[\s\x1b\[0-9;m]+/, '')
    return text.includes('npm_') || text.includes(TOKEN_LINE) || (start.length > 0 && TOKEN_LINE.startsWith(start))
  }
  return {
    push(chunk) {
      pending += chunk
      let end
      while ((end = pending.indexOf('\n')) !== -1) {
        write(scrub(pending.slice(0, end + 1)))
        pending = pending.slice(end + 1)
      }
      if (pending && !mayHoldToken(pending)) {
        write(pending)
        pending = ''
      }
    },
    end() {
      if (pending) write(scrub(pending))
      pending = ''
    },
    get token() {
      return token
    },
    get expires() {
      return expires
    },
  }
}

const place = (repo, env) => [...(env ? ['--env', env] : []), '--repo', repo]
export const saveCommands = (repo, places) => [
  ['secret', 'set', SECRET, ...place(repo)],
  ...places.environments.filter(e => e.secret).map(e => ['secret', 'set', SECRET, ...place(repo, e.name)]),
]
export const removeCommands = (repo, places) => [
  ...(places.repoSecret ? [['secret', 'delete', SECRET, ...place(repo)]] : []),
  ...places.environments.filter(e => e.secret).map(e => ['secret', 'delete', SECRET, ...place(repo, e.name)]),
]

export const npmrc = token => `//registry.npmjs.org/:_authToken=${token}\n`

// ---------------------------------------------------------------------------------------------
// The command.

const say = msg => process.stdout.write(`${msg}\n`)

function ghRunner(owner) {
  // gh acts as the owner of the repos, also when another account is the active one.
  const auth = spawnSync('gh', ['auth', 'token', '--user', owner], { encoding: 'utf8' })
  const env = auth.status === 0 && auth.stdout.trim() ? { ...process.env, GH_TOKEN: auth.stdout.trim() } : process.env
  return (args, input = '') => {
    const run = spawnSync('gh', args, { encoding: 'utf8', input, env })
    if (run.error) throw new Error(`gh: ${run.error.message}`)
    if (run.status !== 0) throw new Error((run.stderr || run.stdout).trim().split('\n').pop() || `gh exited with ${run.status}`)
    return run.stdout
  }
}

function inspect(gh, repo) {
  const repoSecret = JSON.parse(gh(['secret', 'list', '--repo', repo, '--json', 'name'])).some(s => s.name === SECRET)
  const names = gh(['api', `repos/${repo}/environments`, '--jq', '.environments[].name']).split('\n').filter(Boolean)
  const environments = names.map(name => ({
    name,
    secret: JSON.parse(gh(['secret', 'list', '--env', name, '--repo', repo, '--json', 'name'])).some(s => s.name === SECRET),
  }))
  return { repoSecret, environments }
}

const describePlaces = places => {
  const where = [
    ...(places.repoSecret ? [`${SECRET} in the repo`] : []),
    ...places.environments.filter(e => e.secret).map(e => `${SECRET} in the environment ${e.name}`),
  ]
  return where.length ? where.join(', ') : `no ${SECRET}`
}

function createToken(settings) {
  if (!process.stdin.isTTY) say('  (stdin is not a terminal: npm reads the password from it)')
  const { file, args } = ptyCommand(process.platform, ['npm', ...createArgs(settings)])
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { stdio: ['inherit', 'pipe', 'inherit'] })
    const stream = maskStream(text => process.stdout.write(text))
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', chunk => stream.push(chunk))
    child.on('error', error => reject(new Error(`${file}: ${error.message}. Run again with --paste.`)))
    child.on('close', code => {
      stream.end()
      if (stream.token) resolve({ token: stream.token, expires: stream.expires })
      else reject(new Error(`npm made no token (exit code ${code}). Run again, or make the token on npmjs.com and use --paste.`))
    })
  })
}

function readHidden(prompt) {
  const input = process.stdin
  if (!input.isTTY) {
    return new Promise(resolve => {
      let data = ''
      input.setEncoding('utf8')
      input.on('data', chunk => (data += chunk))
      input.on('end', () => resolve(data.split(/\r?\n/)[0].trim()))
    })
  }
  process.stderr.write(prompt)
  return new Promise((resolve, reject) => {
    let value = ''
    const done = error => {
      input.setRawMode(false)
      input.pause()
      input.removeListener('data', onData)
      process.stderr.write('\n')
      error ? reject(error) : resolve(value.trim())
    }
    const onData = text => {
      for (const c of text) {
        if (c === '\r' || c === '\n') return done()
        if (c === '\u0003') return done(new Error('stopped'))
        if (c === '\u007f' || c === '\b') value = value.slice(0, -1)
        else if (c >= ' ') value += c
      }
    }
    input.setRawMode(true)
    input.setEncoding('utf8')
    input.resume()
    input.on('data', onData)
  })
}

async function whoami(token, registry) {
  const res = await fetch(new URL('/-/whoami', registry), { headers: { authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error(`npm does not accept the token (HTTP ${res.status}). Nothing is saved.`)
  return (await res.json()).username
}

function writeSecretFile(file, text) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  writeFileSync(file, text, { mode: 0o600 })
  chmodSync(file, 0o600)
}

async function main(argv) {
  const values = name => argv.flatMap((arg, i) => (arg === name && argv[i + 1] ? [argv[i + 1]] : []))
  const value = name => values(name).at(-1)
  const flag = name => argv.includes(name)

  const familyFile = value('--family') ?? fileURLToPath(new URL('../footer/family.json', import.meta.url))
  const owner = value('--owner') ?? 'joegaudet'
  const registry = value('--registry') ?? NPM
  const localFile = flag('--no-local') ? null : (value('--local-file') ?? defaultLocalFile())
  const repos = targetRepos({
    family: JSON.parse(readFileSync(familyFile, 'utf8')),
    owner,
    extra: [...EXTRA_REPOS, ...values('--repo')],
    only: values('--only'),
  })
  const remove = flag('--remove')
  const yes = flag('--yes')
  const settings = tokenSettings({
    stageOnly: flag('--stage-only'),
    expires: value('--expires') ? Number(value('--expires')) : 30,
    repos: repos.length,
  })

  const gh = ghRunner(owner)
  say(`The Workbench repos (${repos.length}):`)
  const places = new Map()
  for (const repo of repos) {
    try {
      places.set(repo, inspect(gh, repo))
      say(`  ${repo}: ${describePlaces(places.get(repo))}`)
    } catch (error) {
      say(`  ${repo}: cannot read its secrets: ${error.message}`)
    }
  }
  const failed = repos.filter(repo => !places.has(repo))

  if (remove) return removeAll({ gh, places, localFile, yes, failed })

  say('')
  say(`The token: "${settings.name}", ${settings.permission} on all packages, ${settings.expires} days${settings.bypass2fa ? ', 2FA bypass' : ''}.`)
  say(`It goes to the ${SECRET} secret of ${places.size} repos${localFile ? ` and to ${localFile}` : ''}.`)
  if (!yes) {
    say('\nDry run: nothing changed. Add --yes to make the token and save it (--paste to save one from npmjs.com).')
    return failed.length ? 1 : 0
  }
  if (!places.size) throw new Error('no repo to save the token to')

  let token
  let expires = null
  if (flag('--paste')) {
    token = await readHidden(`Paste the npm token (it does not show): `)
  } else {
    say('\nnpm asks for your password and 2FA. The token does not show.\n')
    ;({ token, expires } = await createToken(settings))
  }
  if (!/^npm_[A-Za-z0-9]+$/.test(token ?? '')) throw new Error('that is not an npm token (npm_…). Nothing is saved.')
  const user = await whoami(token, registry)
  say(`\nThe token works for the npm user ${user}.`)

  for (const [repo, where] of places) {
    try {
      for (const args of saveCommands(repo, where)) gh(args, token)
      say(`  ✓ ${repo}: ${describePlaces({ repoSecret: true, environments: where.environments })}`)
    } catch (error) {
      failed.push(repo)
      say(`  ✗ ${repo}: ${error.message}`)
    }
  }
  if (localFile) {
    writeSecretFile(localFile, npmrc(token))
    say(`  ✓ ${localFile} (mode 600)`)
  }

  const old = existsSync(stateFile()) ? JSON.parse(readFileSync(stateFile(), 'utf8')) : null
  const state = {
    name: settings.name,
    user,
    permission: settings.permission,
    made: flag('--paste') ? 'pasted' : 'npm token create',
    saved: new Date().toISOString(),
    expires,
    repos: [...places.keys()].filter(repo => !failed.includes(repo)),
    localFile,
  }
  writeSecretFile(stateFile(), `${JSON.stringify(state, null, 2)}\n`)

  say('\nNext:')
  if (expires) say(`- The token expires at ${expires}. Run this command again before then.`)
  if (settings.bypass2fa) {
    say('- npm stops direct publishing with a 2FA-bypass token in January 2027. Before then, set trust')
    say('  (scripts/release-kit/trust.mjs in each repo), or make a stage-only token (--stage-only).')
  }
  if (localFile) say(`- To publish from this computer with the token: NPM_CONFIG_USERCONFIG=${localFile} pnpm release`)
  if (old?.name && old.name !== settings.name) say(`- Revoke the old token "${old.name}": npm token list, then npm token revoke <id>.`)
  if (failed.length) say(`- Not saved: ${failed.join(', ')}. Fix the access, then run again with --only for each.`)
  return failed.length ? 1 : 0
}

function removeAll({ gh, places, localFile, yes, failed }) {
  const commands = [...places].flatMap(([repo, where]) => removeCommands(repo, where).map(args => ({ repo, args })))
  say('')
  if (!yes) {
    for (const { args } of commands) say(`  would run: gh ${args.join(' ')}`)
    if (localFile && existsSync(localFile)) say(`  would delete ${localFile}`)
    say('\nDry run: nothing changed. Add --yes to delete.')
    return failed.length ? 1 : 0
  }
  for (const { repo, args } of commands) {
    try {
      gh(args)
      say(`  ✓ gh ${args.join(' ')}`)
    } catch (error) {
      failed.push(repo)
      say(`  ✗ gh ${args.join(' ')}: ${error.message}`)
    }
  }
  if (localFile && existsSync(localFile)) {
    rmSync(localFile)
    say(`  ✓ deleted ${localFile}`)
  }
  const old = existsSync(stateFile()) ? JSON.parse(readFileSync(stateFile(), 'utf8')) : null
  if (old) rmSync(stateFile())
  say(`\nRevoke the token on npm${old?.name ? ` ("${old.name}")` : ''}: npm token list, then npm token revoke <id>.`)
  return failed.length ? 1 : 0
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.argv.slice(2)).then(
    code => process.exit(code),
    error => {
      process.stderr.write(`token: ${error.message}\n`)
      process.exit(1)
    },
  )
}
