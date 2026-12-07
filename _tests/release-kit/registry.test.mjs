// The registry helpers, trust.mjs, claim.mjs, unpublished.mjs and audit.mjs of the release kit,
// with a fake fetch: no test reads the network. Run with `npm run test:release-kit` in _tests/.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'

import { auditRepo, githubSource, judge, localSource, report, totals } from '../../ember-workbench/release-kit/audit.mjs'
import { claimSteps, stubManifest, waitForStub } from '../../ember-workbench/release-kit/claim.mjs'
import {
  compareVersions,
  gemspecName,
  normalize,
  npmLatest,
  parseGemFile,
  parsePythonFile,
  pypiLatest,
  pyprojectName,
  pyprojectVersion,
  rubygemsLatest,
} from '../../ember-workbench/release-kit/registry.mjs'
import { lockdownArgs, planPackages, registryForms, trustArgs } from '../../ember-workbench/release-kit/trust.mjs'
import { plan } from '../../ember-workbench/release-kit/unpublished.mjs'

/** A fetch that answers from a map of URL → JSON (or a status number). Other URLs are 404. */
const fakeFetch = routes => async url => {
  const answer = routes[String(url)]
  if (answer === undefined || answer === 404) return { ok: false, status: 404, json: async () => ({}) }
  if (typeof answer === 'number') return { ok: false, status: answer, json: async () => ({}) }
  return { ok: true, status: 200, json: async () => answer, text: async () => JSON.stringify(answer) }
}

const npmDoc = (version, { oidc = false, provenance = oidc, deprecated = false } = {}) => ({
  'dist-tags': { latest: version },
  versions: {
    [version]: {
      _npmUser: oidc
        ? { name: 'GitHub Actions', trustedPublisher: { id: 'github', oidcConfigId: 'x' } }
        : { name: 'joseph.gaudet' },
      dist: provenance ? { attestations: { provenance: { predicateType: 'https://slsa.dev/provenance/v1' } } } : {},
      ...(deprecated && { deprecated: 'placeholder' }),
    },
  },
})

const config = normalize({
  repo: 'joegaudet/benchdog',
  npm: { packages: 'packages/*' },
  pypi: [{ dir: 'python/benchdog', name: 'benchdog' }],
  rubygems: [{ dir: 'ruby/benchdog-rails', name: 'benchdog-rails' }],
})

describe('versions and file names', () => {
  it('compares versions, with a prerelease before its release', () => {
    assert.equal(compareVersions('1.10.0', '1.9.0'), 1)
    assert.equal(compareVersions('0.1.0', '0.1.0'), 0)
    assert.equal(compareVersions('1.0.0-next.0', '1.0.0'), -1)
    assert.equal(compareVersions('11.14.2', '11.15.0'), -1)
    assert.equal(compareVersions('12.0.0', '11.15.0'), 1)
  })

  it('reads the name and the version of a pyproject.toml and the name of a gemspec', () => {
    const toml = '[build-system]\nversion = "9"\n\n[project]\nname = "benchdog-django"\nversion = "0.1.0"\n\n[tool.x]\nversion = "8"\n'
    assert.equal(pyprojectName(toml), 'benchdog-django')
    assert.equal(pyprojectVersion(toml), '0.1.0')
    assert.equal(pyprojectVersion('[project]\nname = "x"\ndynamic = ["version"]\n'), null)
    assert.equal(gemspecName('Gem::Specification.new do |spec|\n  spec.name = "benchdog-rails"\n'), 'benchdog-rails')
  })

  it('finds the name and the version of a wheel and an sdist', () => {
    const names = ['benchdog', 'benchdog-django', 'lattice-grid']
    assert.deepEqual(parsePythonFile('benchdog-0.1.1-py3-none-any.whl', names), { name: 'benchdog', version: '0.1.1' })
    assert.deepEqual(parsePythonFile('benchdog-0.1.1.tar.gz', names), { name: 'benchdog', version: '0.1.1' })
    assert.deepEqual(parsePythonFile('benchdog_django-0.1.1.tar.gz', names), { name: 'benchdog-django', version: '0.1.1' })
    assert.deepEqual(parsePythonFile('lattice_grid-0.2.0-py3-none-any.whl', names), { name: 'lattice-grid', version: '0.2.0' })
    assert.equal(parsePythonFile('other-1.0.0.tar.gz', names), null)
  })

  it('finds the name and the version of a gem, with the longest name first', () => {
    const names = ['benchdog', 'benchdog-rails']
    assert.deepEqual(parseGemFile('benchdog-0.1.1.gem', names), { name: 'benchdog', version: '0.1.1' })
    assert.deepEqual(parseGemFile('benchdog-rails-0.1.1.gem', names), { name: 'benchdog-rails', version: '0.1.1' })
    assert.equal(parseGemFile('benchdog-flipper-0.1.1.gem', names), null)
  })
})

describe('the registries', () => {
  it('tells an OIDC latest version from a token one, a stub, and a name that is not on npm', async () => {
    const fetch = fakeFetch({
      'https://registry.npmjs.org/@a%2foidc': npmDoc('1.0.0', { oidc: true }),
      'https://registry.npmjs.org/@a%2ftoken': npmDoc('1.0.0'),
      'https://registry.npmjs.org/@a%2fstub': npmDoc('0.0.0', { deprecated: true }),
    })
    const oidc = await npmLatest('@a/oidc', fetch)
    assert.equal(oidc.oidc, true)
    assert.equal(oidc.provenance, true)
    assert.equal(oidc.publisher, 'oidc:github')
    const token = await npmLatest('@a/token', fetch)
    assert.equal(token.oidc, false)
    assert.equal(token.publisher, 'joseph.gaudet')
    assert.equal((await npmLatest('@a/stub', fetch)).stub, true)
    assert.deepEqual(await npmLatest('@a/none', fetch), { exists: false })
  })

  it('fails on a registry error, not only on a 404', async () => {
    await assert.rejects(npmLatest('@a/x', fakeFetch({ 'https://registry.npmjs.org/@a%2fx': 500 })), /500/)
  })

  it('reads the PyPI provenance of each file of the latest version', async () => {
    const doc = { info: { version: '0.1.0' }, urls: [{ filename: 'benchdog-0.1.0.tar.gz' }, { filename: 'benchdog-0.1.0-py3-none-any.whl' }] }
    const base = 'https://pypi.org/integrity/benchdog/0.1.0'
    const manual = await pypiLatest('benchdog', fakeFetch({ 'https://pypi.org/pypi/benchdog/json': doc }))
    assert.deepEqual(manual, { exists: true, version: '0.1.0', files: doc.urls.map(u => u.filename), attested: false })
    const signed = await pypiLatest(
      'benchdog',
      fakeFetch({
        'https://pypi.org/pypi/benchdog/json': doc,
        [`${base}/benchdog-0.1.0.tar.gz/provenance`]: { attestation_bundles: [{}] },
        [`${base}/benchdog-0.1.0-py3-none-any.whl/provenance`]: { attestation_bundles: [{}] },
      }),
    )
    assert.equal(signed.attested, true)
    assert.deepEqual(await pypiLatest('lattice-grid', fakeFetch({})), { exists: false })
  })

  it('reads the RubyGems.org attestations of the latest version', async () => {
    const gem = { version: '0.1.0' }
    const fetch = fakeFetch({
      'https://rubygems.org/api/v1/gems/benchdog.json': gem,
      'https://rubygems.org/api/v1/attestations/benchdog-0.1.0.json': [],
      'https://rubygems.org/api/v1/gems/signed.json': gem,
      'https://rubygems.org/api/v1/attestations/signed-0.1.0.json': [{ mediaType: 'x' }],
    })
    assert.deepEqual(await rubygemsLatest('benchdog', fetch), { exists: true, version: '0.1.0', attested: false })
    assert.equal((await rubygemsLatest('signed', fetch)).attested, true)
  })
})

describe('trust.mjs and claim.mjs', () => {
  const latest = new Map([
    ['@b/oidc', { exists: true, version: '1.0.0', oidc: true, publisher: 'oidc:github' }],
    ['@b/token', { exists: true, version: '1.0.0', oidc: false, publisher: 'joseph.gaudet' }],
    ['@b/new', { exists: false }],
  ])
  const names = ['@b/oidc', '@b/token', '@b/new']
  const actions = list => list.map(p => `${p.name}:${p.action}`)

  it('sets trust on the packages whose latest version did not come through OIDC', () => {
    assert.deepEqual(actions(planPackages(names, latest)), ['@b/oidc:skip', '@b/token:trust', '@b/new:skip'])
    assert.deepEqual(actions(planPackages(names, latest, { all: true })), ['@b/oidc:trust', '@b/token:trust', '@b/new:skip'])
    assert.deepEqual(actions(planPackages(names, latest, { only: ['@b/token'] })), ['@b/token:trust'])
    assert.match(planPackages(names, latest)[2].reason, /claim/)
  })

  it('locks only the packages whose latest version came through OIDC, unless --all', () => {
    assert.deepEqual(actions(planPackages(names, latest, { lockdown: true })), ['@b/oidc:lock', '@b/token:skip', '@b/new:skip'])
    assert.deepEqual(actions(planPackages(names, latest, { lockdown: true, all: true })), ['@b/oidc:lock', '@b/token:lock', '@b/new:skip'])
  })

  it('gives the npm commands of the plan', () => {
    assert.deepEqual(trustArgs('@b/x', config), ['trust', 'github', '@b/x', '--repo', 'joegaudet/benchdog', '--file', 'release.yml', '--allow-publish', '--yes'])
    assert.deepEqual(trustArgs('@b/x', config, 'release').slice(7, 9), ['--env', 'release'])
    assert.deepEqual(lockdownArgs('@b/x'), ['access', 'set', 'mfa=publish', '@b/x'])
  })

  it('prints the PyPI and RubyGems.org forms, with a pending publisher for a new name', () => {
    const text = registryForms(config, {
      pypi: new Map([['benchdog', { exists: true }]]),
      rubygems: new Map([['benchdog-rails', { exists: false }]]),
    }).join('\n')
    assert.match(text, /https:\/\/pypi\.org\/manage\/project\/benchdog\/settings\/publishing\//)
    assert.match(text, /Owner: joegaudet {3}Repository name: benchdog {3}Workflow name: release\.yml {3}Environment name: release/)
    assert.match(text, /RubyGems benchdog-rails: not on RubyGems\.org\. Add a pending trusted publisher/)
    assert.match(text, /Gem name: benchdog-rails/)
    // The release also needs the ID of the account, or RubyGems.org refuses to create the gem.
    assert.match(text, /release-kit\.json needs "rubygemsOwner": the ID of your account/)
    const owned = registryForms(
      { ...config, rubygemsOwner: '257293' },
      { rubygems: new Map([['benchdog-rails', { exists: false }]]) },
    ).join('\n')
    assert.doesNotMatch(owned, /needs "rubygemsOwner"/)
  })

  it('claims a name with a deprecated 0.0.0 stub, trust and the lockdown, in that order', () => {
    const steps = claimSteps('@b/new', config, '/tmp/stub')
    assert.deepEqual(steps.map(s => s[0]), ['publish', 'trust', 'deprecate', 'access'])
    assert.deepEqual(steps[0], ['publish', '/tmp/stub', '--access', 'public'])
    assert.equal(steps[2][1], '@b/new@0.0.0')
    assert.deepEqual(stubManifest('@b/new', config).repository, { type: 'git', url: 'git+https://github.com/joegaudet/benchdog.git' })
  })
  it('waits until the registry shows the stub, because npm processes a new package first', async () => {
    let calls = 0
    const fetch = async url => {
      calls += 1
      return calls < 3
        ? { ok: false, status: 404, json: async () => ({}) }
        : { ok: true, status: 200, json: async () => npmDoc('0.0.0') }
    }
    const waits = []
    assert.equal(await waitForStub('@b/new', fetch, { sleep: async ms => waits.push(ms) }), true)
    assert.equal(calls, 3)
    assert.equal(waits.length, 2)
    const never = fakeFetch({})
    assert.equal(await waitForStub('@b/new', never, { sleep: async () => {}, tries: 4 }), false)
  })
})

describe('unpublished.mjs', () => {
  it('keeps only the files of versions that the registry does not have', async () => {
    const fetch = fakeFetch({ 'https://pypi.org/pypi/benchdog/0.1.0/json': {} })
    const result = await plan({
      registry: 'pypi',
      files: ['benchdog-0.1.0.tar.gz', 'benchdog-0.1.0-py3-none-any.whl', 'benchdog_django-0.1.1.tar.gz'],
      names: ['benchdog', 'benchdog-django'],
      fetch,
    })
    assert.deepEqual(result.drop.sort(), ['benchdog-0.1.0-py3-none-any.whl', 'benchdog-0.1.0.tar.gz'])
    assert.deepEqual(result.keep, ['benchdog_django-0.1.1.tar.gz'])
    assert.deepEqual(result.unknown, [])
  })

  it('stops on a file with no name in release-kit.json', async () => {
    const result = await plan({ registry: 'rubygems', files: ['other-1.0.0.gem'], names: ['benchdog'], fetch: fakeFetch({}) })
    assert.deepEqual(result.unknown, ['other-1.0.0.gem'])
  })

  it('asks RubyGems.org for the exact version', async () => {
    const fetch = fakeFetch({ 'https://rubygems.org/api/v2/rubygems/benchdog/versions/0.1.0.json': {} })
    const result = await plan({ registry: 'rubygems', files: ['benchdog-0.1.0.gem', 'benchdog-0.1.1.gem'], names: ['benchdog'], fetch })
    assert.deepEqual(result.keep, ['benchdog-0.1.1.gem'])
  })
})

describe('audit.mjs', () => {
  /** A repo on the disk, from a map of path → text. */
  const fixture = files => {
    const root = mkdtempSync(join(tmpdir(), 'release-kit-audit-'))
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true })
      writeFileSync(join(root, path), text)
    }
    return root
  }
  const benchdog = {
    'packages/core/package.json': JSON.stringify({ name: '@bd/core', version: '0.2.0' }),
    'packages/tests/package.json': JSON.stringify({ name: '@bd/tests', version: '0.2.0', private: true }),
    'python/benchdog/pyproject.toml': '[project]\nname = "benchdog"\nversion = "0.1.1"\n',
    'ruby/benchdog/benchdog.gemspec': 'require_relative "lib/benchdog/version"\nGem::Specification.new do |spec|\n  spec.name = "benchdog"\n  spec.version = Benchdog::VERSION\nend\n',
    'ruby/benchdog/lib/benchdog/version.rb': 'module Benchdog\n  VERSION = "0.1.0"\nend\n',
    'ruby/benchdog-rails/benchdog-rails.gemspec': 'require_relative "../benchdog/lib/benchdog/version"\nGem::Specification.new do |spec|\n  spec.name = "benchdog-rails"\n  spec.version = Benchdog::VERSION\nend\n',
    '.github/workflows/release.yml': 'name: release\n',
    '.github/workflows/bootstrap-publish.yml': 'name: bootstrap\n',
  }
  const registries = fakeFetch({
    'https://registry.npmjs.org/@bd%2fcore': npmDoc('0.2.0', { oidc: true }),
    'https://pypi.org/pypi/benchdog/json': { info: { version: '0.1.0' }, urls: [{ filename: 'benchdog-0.1.0.tar.gz' }] },
    'https://rubygems.org/api/v1/gems/benchdog.json': { version: '0.1.0' },
    'https://rubygems.org/api/v1/attestations/benchdog-0.1.0.json': [],
  })

  it('finds the public npm packages, the Python packages and the gems by convention', async () => {
    const root = fixture(benchdog)
    try {
      const result = await auditRepo('joegaudet/benchdog', { source: localSource(root), fetch: registries })
      assert.deepEqual(result.npm.map(p => [p.name, p.oidc]), [['@bd/core', true]])
      assert.deepEqual(result.pypi.map(p => [p.name, p.local, p.version, p.attested]), [['benchdog', '0.1.1', '0.1.0', false]])
      assert.deepEqual(result.rubygems.map(p => [p.name, p.local, p.exists]), [
        ['benchdog', '0.1.0', true],
        ['benchdog-rails', '0.1.0', false],
      ])
      assert.equal(result.bootstrap, true)
      assert.equal(result.kit, false)
      assert.deepEqual(result.problems, [
        'PyPI benchdog: latest 0.1.0 has no attestation (not OIDC)',
        'RubyGems benchdog: latest 0.1.0 has no attestation (not OIDC)',
        'RubyGems benchdog-rails: not published. A new gem needs "rubygemsOwner" in release-kit.json',
        '.github/workflows/bootstrap-publish.yml is there: delete it',
      ])
      assert.ok(result.warnings.includes('PyPI benchdog: 0.1.1 in the repo is newer than 0.1.0 on the registry'))
      const text = report([result])
      assert.match(text, /^benchdog +1 +1 +0 +0 +benchdog 0\.1\.0, manual +benchdog 0\.1\.0, manual; benchdog-rails: not published +present +no$/m)
      assert.match(text, /0 of 1 repos done\. 1 of 1 npm packages/)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('audits an app repo with no npm package', async () => {
    const root = fixture({
      'release-kit.json': JSON.stringify({ repo: 'joegaudet/kiln', app: { version: 'app/package.json', build: 'pnpm make', artifacts: 'out/*' } }),
      'app/package.json': JSON.stringify({ name: 'kiln', version: '1.0.0', private: true }),
      '.github/workflows/release.yml': 'name: release\n',
    })
    try {
      const result = await auditRepo('joegaudet/kiln', { source: localSource(root), fetch: fakeFetch({}) })
      assert.deepEqual(result.npm, [])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('does not ask for rubygemsOwner when release-kit.json has it', async () => {
    const root = fixture({
      ...benchdog,
      'release-kit.json': JSON.stringify({
        repo: 'joegaudet/benchdog',
        npm: { packages: 'packages/*' },
        rubygems: [{ dir: 'ruby/benchdog-rails', name: 'benchdog-rails' }],
        rubygemsOwner: '257293',
      }),
    })
    try {
      const result = await auditRepo('joegaudet/benchdog', { source: localSource(root), fetch: registries })
      assert.ok(result.problems.includes('RubyGems benchdog-rails: not published'), result.problems.join('; '))
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('reads a repo on GitHub with one tree call', async () => {
    const calls = []
    const files = {
      'release-kit.json': JSON.stringify({ repo: 'joegaudet/x', npm: { packages: 'packages/*' } }),
      'packages/core/package.json': JSON.stringify({ name: '@x/core', version: '1.0.0' }),
      '.github/workflows/release.yml': 'name: release\n',
    }
    const fetch = async url => {
      calls.push(String(url))
      if (String(url).startsWith('https://api.github.com/repos/joegaudet/x/git/trees/HEAD'))
        return { ok: true, json: async () => ({ tree: Object.keys(files).map(path => ({ path })) }) }
      const path = String(url).replace('https://raw.githubusercontent.com/joegaudet/x/HEAD/', '')
      return { ok: true, text: async () => files[path] }
    }
    const source = githubSource('joegaudet/x', { fetch })
    assert.deepEqual(await source.list('packages'), ['core'])
    assert.equal(await source.read('scripts/release-kit/lock.json'), null)
    assert.equal(JSON.parse(await source.read('packages/core/package.json')).name, '@x/core')
    assert.equal(calls.filter(url => url.includes('/git/trees/')).length, 1)
  })

  it('fails a repo with a token secret or the npm-bootstrap environment', () => {
    const { problems } = judge({
      npm: [],
      pypi: [],
      rubygems: [],
      bootstrap: false,
      releaseWorkflow: true,
      kit: true,
      secrets: { secrets: ['RELEASE_APP_PRIVATE_KEY', 'NPM_TOKEN'], environments: [{ name: 'npm-bootstrap', secrets: ['NPM_TOKEN'] }] },
    })
    assert.deepEqual(problems, [
      'the repo secret NPM_TOKEN can publish with a token: delete it (token.mjs --remove)',
      'the environment npm-bootstrap is there: delete it',
      'the secret NPM_TOKEN of the environment npm-bootstrap can publish with a token: delete it (token.mjs --remove)',
    ])
  })

  it('counts the totals of the plan table', () => {
    const repo = (npm, extra = {}) => ({ npm, pypi: [], rubygems: [], bootstrap: true, problems: ['x'], ...extra })
    const t = totals([
      repo([{ exists: true, oidc: true }, { exists: true, oidc: false }]),
      repo([{ exists: false }, { exists: true, oidc: false, stub: true }], { bootstrap: false, problems: [] }),
    ])
    assert.deepEqual(
      { npm: t.npm, npmOidc: t.npmOidc, npmToken: t.npmToken, npmMissing: t.npmMissing, bootstrap: t.bootstrap, done: t.done },
      { npm: 4, npmOidc: 1, npmToken: 1, npmMissing: 2, bootstrap: 1, done: 1 },
    )
  })
})
