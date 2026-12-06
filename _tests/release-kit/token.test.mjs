// Tests of token.mjs: the npm token of the Workbench, made in the console and saved to each repo
// with no copy on the screen, in an argument or in a log. Run with `npm run test:release-kit`.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  EXTRA_REPOS,
  createArgs,
  maskStream,
  npmrc,
  ptyCommand,
  removeCommands,
  saveCommands,
  targetRepos,
  tokenSettings,
} from '../../ember-workbench/release-kit/token.mjs'

const TOKEN_MJS = fileURLToPath(new URL('../../ember-workbench/release-kit/token.mjs', import.meta.url))
const family = { tools: [{ slug: 'jig' }, { slug: 'benchdog' }] }

describe('targetRepos', () => {
  it('takes each tool of family.json, then dovetail', () => {
    assert.deepEqual(EXTRA_REPOS, ['joegaudet/dovetail'])
    assert.deepEqual(targetRepos({ family }), ['joegaudet/jig', 'joegaudet/benchdog', 'joegaudet/dovetail'])
  })

  it('adds --repo, keeps each repo one time, and keeps only --only', () => {
    assert.deepEqual(targetRepos({ family, extra: ['joegaudet/dovetail', 'joegaudet/scribe', 'joegaudet/jig'] }), [
      'joegaudet/jig',
      'joegaudet/benchdog',
      'joegaudet/dovetail',
      'joegaudet/scribe',
    ])
    assert.deepEqual(targetRepos({ family, only: ['joegaudet/benchdog'] }), ['joegaudet/benchdog'])
    assert.throws(() => targetRepos({ family, only: ['joegaudet/nope'] }), /not a Workbench repo: joegaudet\/nope/)
  })
})

describe('the token settings', () => {
  const date = new Date('2026-12-05T12:00:00Z')

  it('makes a publish token for all packages, with 2FA bypass and an expiry', () => {
    const settings = tokenSettings({ expires: 30, date, repos: 13 })
    assert.equal(settings.name, 'ember-workbench-2026-12-05')
    assert.deepEqual(createArgs(settings), [
      'token',
      'create',
      '--name',
      'ember-workbench-2026-12-05',
      '--token-description',
      'Ember Workbench releases: the NPM_TOKEN secret of 13 repos. Made by release-kit/token.mjs.',
      '--expires',
      '30',
      '--packages-all',
      '--packages-and-scopes-permission',
      'read-write',
      '--bypass-2fa',
    ])
  })

  it('makes a stage-only token with no 2FA bypass', () => {
    const args = createArgs(tokenSettings({ stageOnly: true, expires: 7, date, repos: 1 }))
    assert.equal(args[args.indexOf('--packages-and-scopes-permission') + 1], 'read-write-stage-only')
    assert.equal(args[args.indexOf('--expires') + 1], '7')
    assert.ok(!args.includes('--bypass-2fa'))
  })

  it('refuses an expiry that is not a whole number of days from 1', () => {
    for (const expires of [0, -1, 1.5, Number.NaN]) assert.throws(() => tokenSettings({ expires, date, repos: 1 }), /--expires/)
  })
})

describe('ptyCommand', () => {
  const argv = ['npm', 'token', 'create', '--token-description', "Joe's token: 13 repos"]

  it('gives macOS script the command as arguments', () => {
    assert.deepEqual(ptyCommand('darwin', argv), { file: 'script', args: ['-q', '/dev/null', ...argv] })
  })

  it('gives util-linux script one quoted command line', () => {
    assert.deepEqual(ptyCommand('linux', argv), {
      file: 'script',
      args: ['-q', '-e', '-c', `'npm' 'token' 'create' '--token-description' 'Joe'\\''s token: 13 repos'`, '/dev/null'],
    })
  })
})

describe('maskStream', () => {
  const run = chunks => {
    let shown = ''
    const stream = maskStream(text => (shown += text))
    for (const chunk of chunks) stream.push(chunk)
    stream.end()
    return { shown, token: stream.token, expires: stream.expires }
  }
  const TOKEN = 'npm_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'

  it('shows a prompt at once, and keeps the token off the screen', () => {
    let shown = ''
    const stream = maskStream(text => (shown += text))
    stream.push('npm password: ')
    assert.equal(shown, 'npm password: ', 'a prompt has no newline, and shows at once')
    stream.push(`\r\nCreated token ${TOKEN}\r\nexpires: 2027-01-04T00:00:00.000Z\r\n`)
    stream.end()
    assert.equal(stream.token, TOKEN)
    assert.equal(stream.expires, '2027-01-04T00:00:00.000Z')
    assert.doesNotMatch(shown, /AbCdEf/)
    assert.match(shown, /Created token npm_\*{4}/)
  })

  it('finds a token that comes in pieces', () => {
    const line = `Created token ${TOKEN}\n`
    for (const at of [1, 3, 10, 14, 20, line.length - 2]) {
      const result = run([line.slice(0, at), line.slice(at)])
      assert.equal(result.token, TOKEN, `split at ${at}`)
      assert.doesNotMatch(result.shown, /AbCdEf|Ab$|0123456789/, `split at ${at}`)
    }
  })

  it('masks a token in any other form, such as JSON', () => {
    const result = run([`{\n  "token": "${TOKEN}",\n  "expires": "2027-01-04"\n}\n`])
    assert.doesNotMatch(result.shown, /AbCdEf/)
    assert.equal(result.token, null, 'only "Created token" gives the token')
  })
})

describe('the gh commands', () => {
  const places = { repoSecret: true, environments: [{ name: 'npm-bootstrap', secret: true }, { name: 'github-pages', secret: false }] }

  it('saves the repo secret, and each environment secret that exists, so no old token wins', () => {
    assert.deepEqual(saveCommands('joegaudet/dovetail', places), [
      ['secret', 'set', 'NPM_TOKEN', '--repo', 'joegaudet/dovetail'],
      ['secret', 'set', 'NPM_TOKEN', '--env', 'npm-bootstrap', '--repo', 'joegaudet/dovetail'],
    ])
    assert.deepEqual(saveCommands('joegaudet/jig', { repoSecret: false, environments: [] }), [
      ['secret', 'set', 'NPM_TOKEN', '--repo', 'joegaudet/jig'],
    ])
  })

  it('deletes only the secrets that exist', () => {
    assert.deepEqual(removeCommands('joegaudet/dovetail', places), [
      ['secret', 'delete', 'NPM_TOKEN', '--repo', 'joegaudet/dovetail'],
      ['secret', 'delete', 'NPM_TOKEN', '--env', 'npm-bootstrap', '--repo', 'joegaudet/dovetail'],
    ])
    assert.deepEqual(removeCommands('joegaudet/jig', { repoSecret: false, environments: [] }), [])
  })

  it('writes the token file of npm', () => {
    assert.equal(npmrc('npm_x'), '//registry.npmjs.org/:_authToken=npm_x\n')
  })
})

// The whole command, with a fake npm, a fake gh and a fake registry. util-linux `script` gives the
// fake npm a terminal, as the real one does on a laptop.
const HAS_SCRIPT = (() => {
  try {
    execFileSync('script', ['--version'], { stdio: 'ignore' })
    return process.platform === 'linux'
  } catch {
    return false
  }
})()

const FAKE_TOKEN = 'npm_FakeFakeFakeFakeFakeFakeFakeFake1234'

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), 'token-test-'))
  const bin = join(dir, 'bin')
  const calls = join(dir, 'calls')
  mkdirSync(bin)
  mkdirSync(calls)
  // npm: asks for the password, and refuses to work without a terminal, as otplease does.
  writeFileSync(
    join(bin, 'npm'),
    `#!/usr/bin/env bash
echo "$*" > "${calls}/npm-args"
[ -t 1 ] || { echo "npm: stdout is not a terminal" >&2; exit 3; }
printf 'npm password: '
read -r -s pw
printf '\\n'
[ "$pw" = "hunter2" ] || { echo "npm error code E401"; exit 1; }
echo "npm warn token Creating a token that can publish directly to the registry."
echo "Created token ${FAKE_TOKEN}"
echo "expires: 2027-01-04T00:00:00.000Z"
`,
  )
  // gh: dovetail has an old NPM_TOKEN in npm-bootstrap; jig refuses access.
  writeFileSync(
    join(bin, 'gh'),
    `#!/usr/bin/env bash
n=$(ls "${calls}" | grep -c '^gh-' || true)
f="${calls}/gh-$(printf %03d "$n")"
echo "$*" > "$f.args"
case "$*" in
  "auth token --user joegaudet") echo "gho_fake"; exit 0 ;;
  *"--repo joegaudet/jig"*) echo "HTTP 404: Not Found" >&2; exit 1 ;;
  "secret list --repo joegaudet/dovetail --json name") echo '[{"name":"NPM_TOKEN"}]' ;;
  "secret list --repo "*) echo '[]' ;;
  "api repos/joegaudet/dovetail/environments --jq .environments[].name") echo "npm-bootstrap" ;;
  "api repos/"*"/environments --jq .environments[].name") ;;
  "secret list --env npm-bootstrap --repo joegaudet/dovetail --json name") echo '[{"name":"NPM_TOKEN"}]' ;;
  "secret set "*|"secret delete "*) cat > "$f.stdin"; echo "GH_TOKEN=$GH_TOKEN" > "$f.env" ;;
  *) echo "fake gh: unknown $*" >&2; exit 2 ;;
esac
`,
  )
  chmodSync(join(bin, 'npm'), 0o755)
  chmodSync(join(bin, 'gh'), 0o755)
  writeFileSync(join(dir, 'family.json'), JSON.stringify({ tools: [{ slug: 'jig' }, { slug: 'benchdog' }] }))
  return { dir, bin, calls }
}

function registry() {
  const server = createServer((req, res) => {
    const ok = req.url === '/-/whoami' && req.headers.authorization === `Bearer ${FAKE_TOKEN}`
    res.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' })
    res.end(JSON.stringify(ok ? { username: 'tester' } : { error: 'nope' }))
  })
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)))
}

function runToken(box, server, args, input) {
  const { port } = server.address()
  return new Promise(resolve => {
    const child = spawn(
      process.execPath,
      [TOKEN_MJS, '--family', join(box.dir, 'family.json'), '--registry', `http://127.0.0.1:${port}`, '--local-file', join(box.dir, 'home', 'npmrc'), ...args],
      { env: { ...process.env, PATH: `${box.bin}:${process.env.PATH}`, XDG_CONFIG_HOME: join(box.dir, 'config') } },
    )
    let out = ''
    child.stdout.on('data', d => (out += d))
    child.stderr.on('data', d => (out += d))
    child.stdin.end(input)
    child.on('close', code => resolve({ code, out }))
  })
}

const ghCalls = calls =>
  readdirSync(calls)
    .filter(f => f.endsWith('.args'))
    .sort()
    .map(f => {
      const base = join(calls, f.slice(0, -'.args'.length))
      return {
        args: readFileSync(`${base}.args`, 'utf8').trim(),
        stdin: existsSync(`${base}.stdin`) ? readFileSync(`${base}.stdin`, 'utf8') : null,
        env: existsSync(`${base}.env`) ? readFileSync(`${base}.env`, 'utf8').trim() : null,
      }
    })

describe('token.mjs, the whole command', { skip: !HAS_SCRIPT && 'needs util-linux script' }, () => {
  it('makes the token in a terminal and saves it to each repo, with no copy on the screen', async () => {
    const box = sandbox()
    const server = await registry()
    try {
      const { code, out } = await runToken(box, server, ['--yes'], 'hunter2\n')
      assert.equal(code, 1, `jig fails, so the exit code is 1\n${out}`)
      assert.doesNotMatch(out, /FakeFake/, 'the token is not on the screen')
      assert.match(out, /npm password:/)
      assert.match(out, /npm user tester/)
      assert.match(out, /joegaudet\/jig: .*404/)
      assert.match(readFileSync(join(box.calls, 'npm-args'), 'utf8'), /^token create --name ember-workbench-\d{4}-\d\d-\d\d .*--packages-all --packages-and-scopes-permission read-write --bypass-2fa$/m)

      const sets = ghCalls(box.calls).filter(c => c.args.startsWith('secret set'))
      assert.deepEqual(
        sets.map(c => c.args),
        [
          'secret set NPM_TOKEN --repo joegaudet/benchdog',
          'secret set NPM_TOKEN --repo joegaudet/dovetail',
          'secret set NPM_TOKEN --env npm-bootstrap --repo joegaudet/dovetail',
        ],
      )
      for (const c of sets) {
        assert.equal(c.stdin, FAKE_TOKEN, 'gh reads the token on stdin')
        assert.equal(c.env, 'GH_TOKEN=gho_fake', 'gh runs as the owner of the repos')
      }
      for (const c of ghCalls(box.calls)) assert.doesNotMatch(c.args, /FakeFake/, 'no argument has the token')

      const file = join(box.dir, 'home', 'npmrc')
      assert.equal(readFileSync(file, 'utf8'), `//registry.npmjs.org/:_authToken=${FAKE_TOKEN}\n`)
      assert.equal(statSync(file).mode & 0o777, 0o600)
      const state = readFileSync(join(box.dir, 'config', 'ember-workbench', 'npm-token.json'), 'utf8')
      assert.doesNotMatch(state, /FakeFake/, 'the state file has no token')
      assert.equal(JSON.parse(state).expires, '2027-01-04T00:00:00.000Z')
    } finally {
      server.close()
    }
  })

  it('saves a pasted token, and refuses a token that npm does not know', async () => {
    const box = sandbox()
    const server = await registry()
    try {
      const bad = await runToken(box, server, ['--yes', '--paste', '--only', 'joegaudet/benchdog'], 'npm_WrongWrongWrongWrongWrongWrongWrong12\n')
      assert.equal(bad.code, 1)
      assert.match(bad.out, /npm does not accept the token/)
      assert.equal(ghCalls(box.calls).filter(c => c.args.startsWith('secret set')).length, 0, 'nothing is saved')

      const good = await runToken(box, server, ['--yes', '--paste', '--only', 'joegaudet/benchdog', '--no-local'], `${FAKE_TOKEN}\n`)
      assert.equal(good.code, 0, good.out)
      assert.doesNotMatch(good.out, /FakeFake/)
      assert.ok(!existsSync(join(box.calls, 'npm-args')), 'no npm token create')
      assert.ok(!existsSync(join(box.dir, 'home', 'npmrc')), '--no-local writes no file')
      const sets = ghCalls(box.calls).filter(c => c.args.startsWith('secret set'))
      assert.deepEqual(sets.map(c => [c.args, c.stdin]), [['secret set NPM_TOKEN --repo joegaudet/benchdog', FAKE_TOKEN]])
    } finally {
      server.close()
    }
  })

  it('changes nothing without --yes', async () => {
    const box = sandbox()
    const server = await registry()
    try {
      const { code, out } = await runToken(box, server, [], '')
      assert.equal(code, 1, `a repo that gh cannot read makes the dry run fail\n${out}`)
      assert.match(out, /joegaudet\/jig: cannot read its secrets: HTTP 404/)
      assert.match(out, /joegaudet\/dovetail: NPM_TOKEN in the repo, NPM_TOKEN in the environment npm-bootstrap/)
      assert.match(out, /--yes/)
      assert.equal(ghCalls(box.calls).filter(c => /secret (set|delete)/.test(c.args)).length, 0)
      assert.ok(!existsSync(join(box.calls, 'npm-args')))
    } finally {
      server.close()
    }
  })

  it('--remove deletes each NPM_TOKEN secret and the token file', async () => {
    const box = sandbox()
    const server = await registry()
    try {
      mkdirSync(join(box.dir, 'home'))
      writeFileSync(join(box.dir, 'home', 'npmrc'), npmrc(FAKE_TOKEN))
      const { code, out } = await runToken(box, server, ['--remove', '--yes', '--only', 'joegaudet/dovetail'], '')
      assert.equal(code, 0, out)
      assert.deepEqual(
        ghCalls(box.calls)
          .filter(c => c.args.startsWith('secret delete'))
          .map(c => c.args),
        ['secret delete NPM_TOKEN --repo joegaudet/dovetail', 'secret delete NPM_TOKEN --env npm-bootstrap --repo joegaudet/dovetail'],
      )
      assert.ok(!existsSync(join(box.dir, 'home', 'npmrc')))
      assert.match(out, /npm token revoke/)
    } finally {
      server.close()
    }
  })
})
