// Tests for the pure helpers of trust-publishers.mjs. Run: node --test ember-workbench/_release/*.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { GEM_ENV, PYPI_ENV, atLeast, gemspecName, manifests, pyprojectName, trustState } from './trust-publishers.mjs'
import { ENVIRONMENT } from '../release-kit/registry.mjs'

test('manifests finds the npm, PyPI and gem manifests that release.yml publishes', () => {
  const paths = [
    'package.json',
    'packages/core/package.json',
    'packages/core/src/package.json',
    'python/benchdog/pyproject.toml',
    'python/benchdog/tests/pyproject.toml',
    'ruby/benchdog/benchdog.gemspec',
    'test-apps/rails/Gemfile',
    'spikes/ironcalc/ironcalc.gemspec',
  ]
  assert.deepEqual(manifests(paths), {
    npm: ['packages/core/package.json'],
    pypi: ['python/benchdog/pyproject.toml'],
    gems: ['ruby/benchdog/benchdog.gemspec'],
  })
})

test('pyprojectName reads the name of the [project] table only', () => {
  const text = `[build-system]\nname = "not-this"\n\n[project]\nname = "benchdog-django"\nversion = "0.1.0"\n\n[tool.x]\nname = "nor-this"\n`
  assert.equal(pyprojectName(text), 'benchdog-django')
  assert.equal(pyprojectName('[tool.x]\nname = "x"\n'), null)
})

test('gemspecName reads spec.name', () => {
  assert.equal(gemspecName('Gem::Specification.new do |spec|\n  spec.name = "benchdog-rails"\nend\n'), 'benchdog-rails')
  assert.equal(gemspecName("Gem::Specification.new do |s|\n  s.name = 'lattice-grid'\nend\n"), 'lattice-grid')
  assert.equal(gemspecName('nothing here'), null)
})

test('trustState tells no publisher, this repo and release.yml, and a different publisher apart', () => {
  assert.equal(trustState('', 'joegaudet/jig'), 'none')
  assert.equal(trustState('[]\n', 'joegaudet/jig'), 'none')
  const ours = JSON.stringify([{ type: 'github', claims: { repository: 'joegaudet/jig', workflow_ref: { file: 'release.yml' } } }])
  assert.equal(trustState(ours, 'joegaudet/jig'), 'ours')
  // Some providers give the owner and the repository name apart.
  const split = JSON.stringify([{ owner: 'joegaudet', repository: 'jig', file: 'release.yml' }])
  assert.equal(trustState(split, 'joegaudet/jig'), 'ours')
  const otherRepo = JSON.stringify([{ repository: 'someone/jig-fork', file: 'release.yml' }])
  assert.equal(trustState(otherRepo, 'joegaudet/jig'), 'other')
  const otherFile = JSON.stringify([{ repository: 'joegaudet/jig', file: 'publish.yml' }])
  assert.equal(trustState(otherFile, 'joegaudet/jig'), 'other')
})

test('atLeast compares npm versions with 11.15.0', () => {
  assert.equal(atLeast('11.15.0'), true)
  assert.equal(atLeast('11.21.3\n'), true)
  assert.equal(atLeast('12.0.0'), true)
  assert.equal(atLeast('11.14.9'), false)
  assert.equal(atLeast('10.9.9'), false)
})

test('the PyPI and RubyGems.org environments are the environment of the release kit', () => {
  // release.yml of the kit publishes in this environment. A trusted publisher that names another
  // one refuses the publish.
  assert.equal(PYPI_ENV, ENVIRONMENT)
  assert.equal(GEM_ENV, ENVIRONMENT)
})
