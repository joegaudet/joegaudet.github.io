// node --test ember-workbench/_release/trust-bench.test.mjs
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { describe, it } from 'node:test'
import { STEPS, parseArgs, planRepo, scopesOf, selectRepos, stubReadme } from './trust-bench.mjs'

describe('parseArgs', () => {
  it('has the defaults', () => {
    assert.deepEqual(parseArgs([]), { check: false, yes: false, only: null, tools: null, release: true, browser: 'chrome', help: false })
  })

  it('reads each option', () => {
    const opts = parseArgs(['--check', '--yes', '--only', 'npm-claim, pypi', '--tools', 'veneer,ember-lattice', '--no-release', '--browser', 'chromium'])
    assert.deepEqual(opts.only, ['npm-claim', 'pypi'])
    assert.deepEqual(opts.tools, ['veneer', 'ember-lattice'])
    assert.equal(opts.release, false)
    assert.equal(opts.browser, 'chromium')
    assert.ok(opts.check && opts.yes)
  })

  it('refuses an unknown step, an unknown argument and a bad browser', () => {
    assert.throws(() => parseArgs(['--only', 'npm,pypi']), /no step "npm"/)
    assert.throws(() => parseArgs(['--force']), /unknown argument --force/)
    assert.throws(() => parseArgs(['--browser', 'firefox']), /chrome or chromium/)
    assert.throws(() => parseArgs(['--tools']), /--tools needs a value/)
  })
})

describe('the help text', () => {
  it('names each step, in order', () => {
    const text = readFileSync(new URL('./trust-bench.mjs', import.meta.url), 'utf8').split('\nimport ')[0]
    const listed = [...text.matchAll(/^\/\/ {3}([a-z][a-z-]*) {2,}/gm)].map((m) => m[1])
    assert.deepEqual(listed, STEPS)
  })
})

describe('selectRepos', () => {
  const listed = [
    { repo: 'joegaudet/ember-lattice', checkout: '/x/lattice', tool: 'lattice' },
    { repo: 'joegaudet/veneer', checkout: '/x/veneer', tool: 'veneer' },
  ]

  it('takes each repo with no names', () => {
    assert.deepEqual(selectRepos(listed, null), ['joegaudet/ember-lattice', 'joegaudet/veneer'])
  })

  it('takes a tool name or a repo name', () => {
    assert.deepEqual(selectRepos(listed, ['ember-lattice']), ['joegaudet/ember-lattice'])
    assert.deepEqual(selectRepos(listed, ['veneer', 'lattice']), ['joegaudet/veneer', 'joegaudet/ember-lattice'])
  })

  it('refuses a name that is not in repos.txt', () => {
    assert.throws(() => selectRepos(listed, ['kiln']), /no tool "kiln"/)
  })
})

describe('planRepo', () => {
  const npm = (name, more) => ({ name, local: '1.0.0', exists: true, oidc: true, stub: false, ...more })
  const result = {
    repo: 'joegaudet/scribe',
    npm: [
      npm('@scribe-ts/core'),
      npm('@scribe-ts/cli', { exists: false }),
      npm('@scribe-ts/ember', { oidc: false, publisher: 'joegaudet' }),
      npm('@scribe-ts/palette', { oidc: false, stub: true, version: '0.0.0' }),
    ],
    pypi: [
      { dir: 'python/scribe-django', name: 'scribe-django', exists: true, attested: false },
      { dir: 'python/scribe-fastapi', name: 'scribe-fastapi', exists: false, attested: false },
      { dir: 'python/scribe-flask', name: 'scribe-flask', exists: false, attested: false },
      { dir: 'python/scribe-core', name: 'scribe-core', exists: true, attested: true },
    ],
    rubygems: [
      { dir: 'ruby/scribe-rails', name: 'scribe-rails', exists: true, attested: false },
      { dir: 'ruby/scribe-hanami', name: 'scribe-hanami', exists: false, attested: false },
    ],
  }
  const config = {
    repo: 'joegaudet/scribe',
    pypi: [{ dir: 'python/scribe-django', name: 'scribe-django' }, { dir: 'python/scribe-fastapi', name: 'scribe-fastapi' }, { dir: 'python/scribe-core', name: 'scribe-core' }],
    rubygems: [{ dir: 'ruby/scribe-rails', name: 'scribe-rails', gemspec: 'scribe-rails.gemspec' }, { dir: 'ruby/scribe-hanami', name: 'scribe-hanami', gemspec: 'scribe-hanami.gemspec' }],
    rubygemsOwner: '257293',
  }

  it('claims the npm names that are not on npm', () => {
    assert.deepEqual(planRepo(result, config).claim, ['@scribe-ts/cli'])
  })

  it('sets trust on each npm package whose latest version did not come through OIDC, a stub too', () => {
    // The trust of a stub expires after 2 days with no publish, so the step looks at it again.
    assert.deepEqual(planRepo(result, config).trust, ['@scribe-ts/ember', '@scribe-ts/palette'])
  })

  it('adds a publisher for each listed PyPI project and gem that has no attested release', () => {
    const plan = planRepo(result, config)
    assert.deepEqual(plan.pypi, [{ name: 'scribe-django', pending: false }, { name: 'scribe-fastapi', pending: true }])
    assert.deepEqual(plan.gems, [{ name: 'scribe-rails', pending: false }, { name: 'scribe-hanami', pending: true }])
  })

  it('skips a project or a gem that release-kit.json does not list: the release does not publish it', () => {
    assert.deepEqual(planRepo(result, config).unlisted, ['PyPI scribe-flask'])
  })

  it('skips a new gem when release-kit.json has no rubygemsOwner', () => {
    const plan = planRepo(result, { ...config, rubygemsOwner: null })
    assert.deepEqual(plan.gems, [{ name: 'scribe-rails', pending: false }])
    assert.deepEqual(plan.noOwner, ['scribe-hanami'])
  })

  it('has empty lists for a repo with no release-kit.json', () => {
    const plan = planRepo({ repo: 'joegaudet/kiln', npm: [], pypi: [], rubygems: [] }, null)
    assert.deepEqual(plan, { repo: 'joegaudet/kiln', claim: [], trust: [], pypi: [], gems: [], unlisted: [], noOwner: [] })
  })
})

describe('scopesOf', () => {
  it('gives each npm scope one time, and no scope for a name with none', () => {
    assert.deepEqual(scopesOf(['@veneer-ts/core', 'ember-formwright', '@veneer-ts/ember', '@inlay-ts/cli']), ['veneer-ts', 'inlay-ts'])
  })
})

describe('stubReadme', () => {
  it('is the README of claim.mjs', () => {
    assert.equal(
      stubReadme('@veneer-ts/core', { repo: 'joegaudet/veneer' }),
      '# @veneer-ts/core\n\nThis version is a placeholder. It reserves the name for [joegaudet/veneer](https://github.com/joegaudet/veneer).\nInstall a later version.\n',
    )
  })
})
